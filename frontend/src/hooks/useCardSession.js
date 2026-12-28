import { useState, useEffect, useRef, useCallback } from 'react'
import { track } from '../lib/track'
import { runFigures, runWhere } from '../lib/runTrail'
import { parkedPairs } from '../lib/outbox'
import { packDeals } from '../stores/pack'
import { reviewsSettled } from '../lib/reviews'
import { onCardSetAside } from '../stores/setAside'

// Once the queue drops to this many unreviewed cards, kick off a
// background refill — small enough that a refill is rarely idle for
// long, big enough that a burst of fast answers doesn't outrun it.
const REFILL_AT = 4

// How long a resumed queue waits on `checkCached` before it plays as
// saved. A warm backend answers in well under a second; a cold one can
// take thirty, and a spinner for thirty seconds is exactly what the
// saved queue exists to spare a returning learner. Past this the queue
// plays as saved, and the late answer still trims every card behind
// the one on screen.
const CHECK_WAIT_MS = 2500

// How long a card just answered stays out of every refill. Its review
// POST is fire-and-forget, and until it lands the backend still holds
// the card as due (or new), so a refill in that window was handed it
// straight back: answered at a card every two seconds, the same three
// or four kana came round again ten seconds later, in the same order.
// Held until every review in the air has settled, at least the FLOOR
// (a refill already out asked before the answer), at most the CEILING
// (a review that never answers must not hide its card for good; the
// shortest learning step is thirty seconds).
const ANSWERED_FLOOR_MS = 8000
const ANSWERED_CEILING_MS = 30000

// What a refill names in `exclude` is bounded on the server (plan 211:
// core/auth.EXCLUDE_IDS_MAX entries of 64 characters, EXCLUDE_MAX; held
// equal by backend/tests/test_query_bounds.py). A run never comes near
// it -- a few cards in hand and the answers of the last thirty seconds --
// but a run kept past it would be refused every refill, so the list
// keeps the cards in hand first, then the most recent answers, and
// stops at the bound. A card that falls off is caught by the refill's
// own de-dup.
export const EXCLUDE_IDS_MAX = 200
export const EXCLUDE_MAX = EXCLUDE_IDS_MAX * 64

export function excludeFor(held, recent) {
  const out = []
  const seen = new Set()
  let chars = 0
  const take = key => {
    if (seen.has(key)) return true
    const cost = key.length + (out.length ? 1 : 0)
    if (out.length >= EXCLUDE_IDS_MAX || chars + cost > EXCLUDE_MAX) return false
    seen.add(key)
    out.push(key)
    chars += cost
    return true
  }
  for (const key of held) if (!take(key)) return out
  for (let i = recent.length - 1; i >= 0; i--) if (!take(recent[i])) return out
  return out
}

// Bump when the shape of a cached card changes. Every storageKey built
// by sessionKey() carries this, so a bump orphans (and then sweeps) the
// old caches instead of feeding a stale shape to a renderer that no
// longer understands it. Only the deck-study screen used to version its
// key; the other four had no version at all, which is why a payload
// change could hand `choices.map` an undefined.
// v4: the study-mode taxonomy changed, so a v3 entry's storage key
// names a retired mode ('qcm-kj-m', 'flashcard'). sweepStaleCaches
// deletes them; without the bump they would refetch under a key the
// backend no longer serves.
// v5: not a shape change but a CONTENT one, and the only bump so far
// that had to be. Kanji/VocabScreen's translate-on-language-change
// wrote an empty meaning over any word the target language has no
// entry for, and updateCurrent below persists what it writes — so
// those cards are sitting in v4 caches with `meaning: ""` and would
// still reveal blank on a client carrying the fix. A bump is the only
// thing that reaches them.
// v6: grammar payloads changed shape (plan 087) — a sentence's
// translation is `tr` rather than `en`, a new card carries `lesson`, a
// contrast card `contrast`, every card `raw_id` — and the grammar key
// gained a language segment (GrammarRun). A v5 grammar queue would
// hand a renderer reading `tr` an undefined.
// v7: every rating in a card's review_preview gained `due_in` (plan
// 126), which the desk's card panel prints on each verdict's tile. A v6
// queue was served before the field existed, so a resumed one drew "—"
// on every tile until the learner had answered their way past it.
// v8: every card gained `progress` and every rating in its review_preview
// its own (plan 147), the band along the card's foot. A v7 queue would
// draw no band on a card still learning until it had been answered past.
// v9: a grammar card gained its furigana -- `grammar_furigana` and
// `structure_furigana` over the rule and its formation, `choices_furigana`
// over options that are patterns (which b2f's now are, where a v8 card
// holds meanings no option could be graded right against). A v8 grammar
// queue would print 中 with no なか until it had been answered past.
// v10: every rating in a ladder card's review_preview gained `step` and
// `passed` (plan 198), where the rating leaves the point on its line, which
// the desk's card panel draws on the walk. A v9 ladder queue would draw
// the four tiles it drew before until it had been answered past.
const CACHE_VERSION = 'v10'

const KEY_PREFIX = 'jp-session'

/**
 * Build a session storage key. Screens must use this rather than
 * assembling the string themselves, so the version segment can never be
 * forgotten on one screen and present on another.
 *
 *   sessionKey('kanji', level, mode) -> 'jp-session:v3:kanji:N5:kanji.flashcard.f2b'
 */
export function sessionKey(...parts) {
  return [KEY_PREFIX, CACHE_VERSION, ...parts].join(':')
}

/** The placeholder key used while a screen's selection is incomplete. */
export const IDLE_KEY = 'idle'

// 足跡 — which SORT of run this is, and nothing narrower.
//
// A storage key is `jp-session:v5:<kind>:<what>:<mode>`, and `<what>`
// is a deck id or a theme slug -- content the learner named. So only
// the kind is ever read out of it, against a closed list: a key shaped
// unexpectedly answers 'other' rather than leaking the segment.
const RUN_KINDS = new Set(['kana', 'vocab', 'kanji', 'grammar', 'today', 'deck'])

function runKind(key) {
  const kind = String(key).split(':')[2]
  return RUN_KINDS.has(kind) ? kind : 'other'
}

// The JLPT level, when the key's `<what>` segment is one. For a theme,
// a deck or a tier that segment is a slug the learner may have named,
// so it is read against the five levels and is otherwise absent.
const RUN_LEVELS = new Set(['N5', 'N4', 'N3', 'N2', 'N1'])

function runLevel(key) {
  const level = String(key).split(':')[3]
  return RUN_LEVELS.has(level) ? level : undefined
}

// A cached entry has to be an array of card-shaped objects, and every
// card has to belong to the mode we're about to render it in. Without
// this check a queue cached under an older payload shape reaches a
// renderer that assumes fields it doesn't have.
function isUsableQueue(value, mode) {
  if (!Array.isArray(value)) return false
  return value.every(card => (
    card !== null
    && typeof card === 'object'
    && typeof card.card_id === 'string'
    && card.card_id.length > 0
    && (mode == null || card.mode == null || card.mode === mode)
  ))
}

function loadCache(storageKey, mode, validateCard) {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!isUsableQueue(parsed, mode)) {
      window.localStorage.removeItem(storageKey)
      return []
    }
    if (validateCard && !parsed.every(validateCard)) {
      window.localStorage.removeItem(storageKey)
      return []
    }
    return parsed
  } catch {
    // Unparseable — drop it rather than leaving a poison entry that
    // fails again on every future mount.
    try { window.localStorage.removeItem(storageKey) } catch { /* ignore */ }
    return []
  }
}

function saveCache(storageKey, queue) {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(queue))
  } catch {
    // Storage full/disabled — session just won't survive a reload,
    // nothing else about the current session is affected.
  }
}

// Delete session caches left behind by an older CACHE_VERSION. Runs
// once per page load; without it every taxonomy or payload change leaves
// its dead caches in localStorage forever.
let sweptThisLoad = false
function sweepStaleCaches() {
  if (sweptThisLoad) return
  sweptThisLoad = true
  try {
    const keep = `${KEY_PREFIX}:${CACHE_VERSION}:`
    const doomed = []
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i)
      if (key && key.startsWith(`${KEY_PREFIX}:`) && !key.startsWith(keep)) doomed.push(key)
    }
    doomed.forEach(key => window.localStorage.removeItem(key))
  } catch {
    // Storage unavailable — nothing to sweep.
  }
}

/**
 * Maintains a local queue of cards for one study session (one deck +
 * mode) and answers "what's the next card" out of that queue instead
 * of fetching one, so advancing between cards never waits on a
 * network round trip. The queue refills itself in the background
 * before it runs dry.
 *
 * @param {string} storageKey  built with sessionKey(); changing it
 *   starts a fresh session for the new key.
 * @param {(count: number, excludeIds: string[], signal: AbortSignal, answered: Set<string>) => Promise<object[]>} fetchBatch
 *   Resolves to card objects, each with a `card_id`. Must THROW on a
 *   failed request rather than resolving to [] — see `done` below.
 *   `excludeIds` holds the cards in hand and the ones just answered
 *   whose review may still be on its way; `answered` names the latter,
 *   for a screen that counts what is held (Today's quota).
 *   The `signal` is aborted on unmount and on key change; the hook also
 *   applies its own timeout, so implementations no longer need one.
 * @param {number} [batchSize=10]
 * @param {string} [mode]  the mode these cards belong to; used to reject
 *   a cache written for a different mode.
 * @param {(card: object) => boolean} [validateCard]  extra per-mode
 *   shape check for cached cards, e.g. asserting an MCQ-hinted mode's
 *   cards actually carry choices.
 * @param {() => string[]} [extraExcludeIds]  ids to exclude on top of
 *   the queued ones — the just-reviewed set, so a fire-and-forget review
 *   POST that hasn't landed yet can't have its card handed straight back.
 * @param {(card: object) => string} [cardKey]  what makes a card unique
 *   within this session, for the exclude list and the de-dup on refill.
 *   Defaults to its `card_id`, which is right for every session with ONE
 *   mode. The daily queue is mixed-mode and can legitimately hold the
 *   same card under two of them — 土 as a flashcard and 土 as a writing
 *   drill — so it passes `${card_id}|${mode}`. With the default, the
 *   refill de-dup below would silently drop whichever of the two arrived
 *   second, and the learner would never be asked it.
 * @param {number} [fetchTimeoutMs=10000]
 * @param {(cards: {card_id: string, mode: string, stage?: string}[], signal: AbortSignal) => Promise<{card_id: string, mode: string}[]>} [checkCached]
 *   Asked before a saved queue is resumed: resolves to the saved cards
 *   that have been answered since and are not due again, which are
 *   dropped. Without it the saved queue replays exactly as it was
 *   saved, and it is per screen and per device, so a card cleared in
 *   Today, in another section holding the same card, on another device
 *   or while a stamp held the queue came straight back out of it — days
 *   before it was due. The screens pass lib/reviews' staleCards.
 *
 * ── Resuming ──
 * With `checkCached`, a saved queue is held back (`loading`) until the
 * answer arrives, then shown without what it named. If the answer takes
 * longer than CHECK_WAIT_MS, or fails, the queue plays as saved — the
 * old behaviour, and better than a spinner — and a late answer still
 * drops every named card except the one already on screen, which the
 * learner may be answering.
 *
 * ── On failure ──
 * `error` is set only when a fetch fails AND the queue is empty, so a
 * cache-seeded queue still degrades silently the way it always has. The
 * hook then retries on its own with exponential backoff, because the
 * localStorage mirror was only ever a partial answer to a cold-starting
 * backend: it helps a returning user and does nothing at all for a first
 * visit. `retry()` is exposed for an explicit user-facing button.
 *
 * `done` is set ONLY on a successful empty response. A failed request can
 * no longer masquerade as an exhausted deck — which is what used to make
 * an expired token play the "quiz complete" fanfare.
 */
export function useCardSession({
  storageKey,
  fetchBatch,
  batchSize = 10,
  mode,
  validateCard,
  extraExcludeIds,
  cardKey = c => c.card_id,
  fetchTimeoutMs = 10000,
  checkCached,
}) {
  sweepStaleCaches()

  // Read through a ref, like advance in useReviewGates: a screen builds
  // it fresh on most renders, and only a key change should restart a
  // check.
  const checkRef = useRef(checkCached)
  useEffect(() => { checkRef.current = checkCached })

  const [saved] = useState(() => loadCache(storageKey, mode, validateCard))
  const holdSaved = Boolean(checkCached) && storageKey !== IDLE_KEY && saved.length > 0
  const [queue, setQueue] = useState(holdSaved ? [] : saved)
  // A saved queue held back while checkCached is asked about it, keyed
  // to its session so a check can never resume one session's queue
  // under another's key. Null when nothing is waiting.
  const [pending, setPending] = useState(holdSaved ? { key: storageKey, cards: saved } : null)
  const [done, setDone] = useState(false)
  const [fetching, setFetching] = useState(!holdSaved && saved.length === 0)
  const [error, setError] = useState(null)

  // Monotonic session generation. Bumped whenever storageKey changes.
  //
  // This replaces the old single `refillingRef` boolean, which was the
  // cause of the worst loading bug in the app: switching mode while a
  // refill was in flight left the boolean true, so the NEW session's
  // refill bailed out immediately; then the old response's `finally`
  // cleared the flag with nothing left to re-trigger the effect (its
  // deps were all unchanged), and the screen stayed blank forever.
  //
  // With a generation counter there is nothing to re-arm: a refill is
  // in flight for this session iff refillGenRef === genRef, so a new
  // generation is automatically free to fetch.
  const genRef = useRef(0)
  const refillGenRef = useRef(-1)
  const abortRef = useRef(null)
  const retryTimerRef = useRef(null)
  const attemptsRef = useRef(0)
  // The check on a resumed queue and its CHECK_WAIT_MS timer. Owned by
  // the generation, not by the effect that starts them: showing the
  // queue on the timer ends `pending`, and the check has to outlive
  // that to trim the queue late.
  const checkAbortRef = useRef(null)
  const checkTimerRef = useRef(null)
  // Read inside refill() so the callback doesn't have to depend on
  // `queue` — depending on it made refill a new function on every single
  // answer, which is half of why the old trigger effect was so fragile.
  // Synced in an effect rather than during render; effects run in
  // declaration order, so this lands before the refill trigger below.
  const queueRef = useRef(queue)
  useEffect(() => { queueRef.current = queue }, [queue])

  const activeKeyRef = useRef(storageKey)

  // The cards popped by advance() whose review may not have landed yet,
  // by cardKey. See ANSWERED_FLOOR_MS. Every screen used to need its
  // own copy through extraExcludeIds, and four of the six had none.
  const answeredRef = useRef(new Set())
  // The cards set aside during this run (plan 328, below).
  const setAsideRef = useRef(new Set())
  // advance() reads cardKey through a ref: its default is a new
  // function on every render.
  const cardKeyRef = useRef(cardKey)
  useEffect(() => { cardKeyRef.current = cardKey })
  const holdAnswered = useCallback((key) => {
    if (answeredRef.current.has(key)) return
    answeredRef.current.add(key)
    const floor = new Promise(r => setTimeout(r, ANSWERED_FLOOR_MS))
    Promise.all([floor, reviewsSettled(ANSWERED_CEILING_MS)])
      .then(() => answeredRef.current.delete(key))
  }, [])

  // The cards whose answer has not reached the server, by cardKey (plan
  // 365): it waits on the device, past any ceiling, and until it lands
  // the server still deals its card. A run of one mode keys its cards by
  // id alone, so another mode's answer to the same card is no reason.
  const parkedKeys = useCallback(() => (
    // The pack has taken them already (plan 374), and brings a card missed
    // offline back in its minutes.
    packDeals(mode) ? [] : parkedPairs().filter(p => mode == null || p.mode === mode).map(p => cardKeyRef.current(p))
  ), [mode])

  // 足跡 — one run, from the first card to whatever ended it.
  //
  // Here rather than in the seven run screens because they all share
  // this hook and none of them share anything else; a screen added
  // later gets counted without its author having to know that counting
  // is a thing that happens.
  //
  // `answered` is bumped in advance() below, which is the one call a
  // screen makes per card. A run that unmounts with answers behind it
  // and no `done` is an abandonment -- which is the number that
  // matters, since a session nobody finishes is a mode nobody likes.
  //
  // Since plan 218 each end also carries how the run went, read off the
  // run's tally (stores/runTally.js, which useReviewGates starts with
  // the run): engaged ms, the time per card's median and slow tail, how
  // many were right (lib/runTrail.js runFigures). `where` is the door,
  // from the screen the run is on, read once at its start.
  const runRef = useRef({ at: 0, answered: 0, done: false, where: 'other' })

  useEffect(() => {
    if (storageKey === IDLE_KEY) return undefined
    const run = { at: Date.now(), answered: 0, done: false, where: runWhere() }
    runRef.current = run
    const kind = runKind(storageKey)
    const level = runLevel(storageKey)
    track('run_start', { kind, mode, level, where: run.where })
    return () => {
      // Finished runs report themselves below; a run nobody answered a
      // single card in is a screen someone glanced at, and screen_view
      // already said so.
      if (run.done || run.answered === 0) return
      track('run_abandon', { kind, mode, level, done: run.answered, where: run.where, ...runFigures() })
    }
  }, [storageKey, mode])

  useEffect(() => {
    if (!done || storageKey === IDLE_KEY) return
    const run = runRef.current
    if (run.done) return
    run.done = true
    track('run_complete', {
      kind: runKind(storageKey),
      mode,
      level: runLevel(storageKey),
      items: run.answered,
      secs: Math.round((Date.now() - run.at) / 1000),
      where: run.where,
      ...runFigures(),
    })
  }, [done, storageKey, mode])

  const clearRetry = useCallback(() => {
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current)
      retryTimerRef.current = null
    }
  }, [])

  const stopCheck = useCallback(() => {
    checkAbortRef.current?.abort()
    checkAbortRef.current = null
    if (checkTimerRef.current) {
      clearTimeout(checkTimerRef.current)
      checkTimerRef.current = null
    }
  }, [])

  // Deck/mode changed — start a fresh session for the new key instead
  // of refilling the old queue under a new name.
  useEffect(() => {
    if (activeKeyRef.current === storageKey) return
    activeKeyRef.current = storageKey
    genRef.current += 1
    clearRetry()
    stopCheck()
    attemptsRef.current = 0
    abortRef.current?.abort()
    abortRef.current = null

    const cached = loadCache(storageKey, mode, validateCard)
    const hold = Boolean(checkRef.current) && storageKey !== IDLE_KEY && cached.length > 0
    setQueue(hold ? [] : cached)
    setPending(hold ? { key: storageKey, cards: cached } : null)
    setDone(false)
    setError(null)
    setFetching(!hold && cached.length === 0)
    // validateCard is a fresh closure on most renders; the guard above
    // means only a real key change gets past the early return anyway.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey, mode, clearRetry, stopCheck])

  // Abort whatever is in flight when the component goes away.
  useEffect(() => () => {
    genRef.current += 1
    abortRef.current?.abort()
    if (retryTimerRef.current) clearTimeout(retryTimerRef.current)
    stopCheck()
  }, [stopCheck])

  // Ask about a resumed queue before it plays. See checkCached above.
  useEffect(() => {
    if (!pending || pending.key !== storageKey) return
    const gen = genRef.current
    const cards = pending.cards
    const pairKey = c => `${c.card_id}|${c.mode ?? mode}`
    let shown = false

    const show = (next) => {
      shown = true
      if (checkTimerRef.current) {
        clearTimeout(checkTimerRef.current)
        checkTimerRef.current = null
      }
      saveCache(storageKey, next)
      setQueue(next)
      setPending(null)
      // Nothing left means a refill is next, not a finished deck.
      setFetching(next.length === 0)
    }

    const controller = new AbortController()
    checkAbortRef.current = controller
    checkTimerRef.current = setTimeout(() => {
      checkTimerRef.current = null
      if (gen === genRef.current && !shown) show(cards)
    }, CHECK_WAIT_MS)

    const asked = cards
      .map(c => ({ card_id: c.card_id, mode: c.mode ?? mode, stage: c.stage }))
      .filter(c => typeof c.mode === 'string' && c.mode.length > 0)

    Promise.resolve()
      .then(() => (asked.length > 0 ? checkRef.current(asked, controller.signal) : []))
      .then(stale => {
        if (gen !== genRef.current) return
        const drop = new Set((Array.isArray(stale) ? stale : []).map(pairKey))
        const kept = c => !drop.has(pairKey(c))
        if (!shown) {
          show(cards.filter(kept))
          return
        }
        // Too late to hold the queue back: it is on screen, and its
        // head may be mid-answer — dropping that would make advance()
        // pop the card behind it instead. Everything behind it is fair.
        setQueue(q => {
          if (q.length < 2) return q
          const next = [q[0], ...q.slice(1).filter(kept)]
          if (next.length === q.length) return q
          saveCache(storageKey, next)
          return next
        })
      })
      .catch(() => {
        // Offline or refused: play the queue as saved, as it always did.
        if (gen === genRef.current && !shown) show(cards)
      })
      .finally(() => {
        if (checkAbortRef.current === controller) checkAbortRef.current = null
      })
  }, [pending, storageKey, mode])

  const refill = useCallback(async () => {
    const gen = genRef.current
    if (refillGenRef.current === gen) return
    if (storageKey === IDLE_KEY) return
    refillGenRef.current = gen

    const controller = new AbortController()
    abortRef.current = controller
    const timer = setTimeout(() => controller.abort(), fetchTimeoutMs)

    const queued = queueRef.current
    if (queued.length === 0) setFetching(true)

    try {
      const answered = new Set(answeredRef.current)
      // `answered` and the screen's own list are oldest first.
      const excludeIds = excludeFor(queued.map(cardKey), [
        ...parkedKeys(),
        ...answered,
        ...(extraExcludeIds ? extraExcludeIds() : []),
      ])
      const fresh = await fetchBatch(batchSize, excludeIds, controller.signal, answered)

      // The session moved on while this was in flight — drop the
      // response rather than merging stale cards into the new one.
      if (gen !== genRef.current) return

      attemptsRef.current = 0
      setError(null)

      if (fresh.length === 0) {
        // Only a SUCCESSFUL empty response means the deck is finished.
        if (queueRef.current.length === 0) setDone(true)
      } else {
        setQueue(q => {
          // De-dup by the session's own card identity (see cardKey):
          // the old blind append could seat the same card twice when a
          // refill raced a key change.
          // A card answered while this batch was out is no fresher
          // for it.
          const seen = new Set([...q.map(cardKey), ...answeredRef.current, ...parkedKeys()])
          // Nor is a card set aside while it was out (plan 328).
          const merged = [...q, ...fresh.filter(c => !seen.has(cardKey(c)) && !setAsideRef.current.has(c?.card_id))]
          saveCache(storageKey, merged)
          return merged
        })
      }
    } catch (e) {
      if (gen !== genRef.current) return
      // A cache-seeded queue keeps playing; only a genuinely empty
      // session surfaces the failure.
      if (queueRef.current.length === 0) {
        setError(e)
        // Back off and retry — a cold-starting backend recovers on its
        // own without the user having to tap anything.
        const attempt = attemptsRef.current
        attemptsRef.current = attempt + 1
        if (attempt < 4) {
          clearRetry()
          retryTimerRef.current = setTimeout(() => {
            retryTimerRef.current = null
            if (gen === genRef.current) {
              refillGenRef.current = -1
              setError(null)
            }
          }, 1000 * 2 ** attempt)
        }
      }
    } finally {
      clearTimeout(timer)
      if (abortRef.current === controller) abortRef.current = null
      // Generation-guarded: clearing this for a session that has already
      // been replaced is exactly what stranded the new one.
      if (gen === genRef.current) {
        refillGenRef.current = -1
        setFetching(false)
      }
    }
  }, [storageKey, fetchBatch, batchSize, extraExcludeIds, cardKey, fetchTimeoutMs, clearRetry, parkedKeys])

  useEffect(() => {
    // Not while a resumed queue is held back: a batch fetched now would
    // exclude none of it, and could hand back the very cards the check
    // is about to keep.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- refill() is a real network fetch (batched card refill), not a state reset; its own setFetching(true)/setState-on-response calls are the point of this effect, driven by whether the queue has run low. Not an id-keyed reset a key-remount could replace.
    if (!pending && !done && !error && queue.length <= REFILL_AT) refill()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue.length, storageKey, done, error, pending])

  /** Explicit user-facing retry, for the error panel's button. */
  const retry = useCallback(() => {
    clearRetry()
    attemptsRef.current = 0
    refillGenRef.current = -1
    setError(null)
    setDone(false)
  }, [clearRetry])

  // 回送 (plan 328): a card set aside leaves the run in every mode it
  // holds, unanswered -- the next card shows, and nothing is counted.
  // Kept for the run, so a batch already on its way cannot bring it
  // back; the server deals it no more after that.
  useEffect(() => onCardSetAside(cardId => {
    setAsideRef.current.add(cardId)
    setQueue(q => {
      if (!q.some(c => c?.card_id === cardId)) return q
      const next = q.filter(c => c?.card_id !== cardId)
      saveCache(storageKey, next)
      return next
    })
  }), [storageKey])

  // Pop the front card off — call this once a review has been
  // recorded (fire-and-forget, same as today) and the next card
  // should show. No fetch happens here; the card is already in hand.
  const advance = useCallback(() => {
    runRef.current.answered += 1
    setQueue(q => {
      if (q.length > 0) holdAnswered(cardKeyRef.current(q[0]))
      const next = q.slice(1)
      saveCache(storageKey, next)
      return next
    })
  }, [storageKey, holdAnswered])

  // Patch the current (head) card in place without advancing —
  // e.g. Kanji/Vocab re-translating the displayed card after a UI
  // language change. `updater` is either a partial object to merge
  // in, or a function old -> new (mirrors setState's two forms).
  const updateCurrent = useCallback((updater) => {
    setQueue(q => {
      if (q.length === 0) return q
      const [head, ...rest] = q
      const nextHead = typeof updater === 'function' ? updater(head) : { ...head, ...updater }
      const next = [nextHead, ...rest]
      saveCache(storageKey, next)
      return next
    })
  }, [storageKey])

  return {
    current: queue[0] ?? null,
    queueLength: queue.length,
    // Only a genuine "nothing to show yet" state — not shown once the
    // cache (or a previous fetch) has put at least one card in hand,
    // even while a refill is quietly running behind it. A resumed queue
    // being checked is "nothing to show yet" too.
    loading: (fetching || pending !== null) && queue.length === 0,
    done,
    // Non-null only when there is nothing to show AND the last fetch
    // failed. Screens must render an error state for this, or a failed
    // session shows an empty pane with no explanation (which is what it
    // used to do).
    error,
    retry,
    advance,
    updateCurrent,
  }
}
