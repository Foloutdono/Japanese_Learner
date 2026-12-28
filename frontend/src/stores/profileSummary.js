import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { apiFetch } from '../lib/api'
import { xpThreshold } from '../domain/xpCurve'
import { moveKept } from '../lib/device/kept'

// ── Level/XP summary, shared by the HUD's level roundel, the pass
// and the settings ─────────────────────────────────────────────
// A small shared store rather than one fetch per consumer: `cache` is
// the last known summary, `listeners` are every currently-mounted
// hook instance's setState. Real fetches are TTL'd so navigating
// between screens (which remounts these components constantly)
// doesn't refetch on every single navigation; `applyXpGain` pushes an
// immediate optimistic update to every listener in between fetches,
// so the level bar/ring visibly move right after a review instead of
// sitting frozen until the next real fetch lands.
let cache = null
let cacheAt = 0
// Which account the cache belongs to, counted up every time one leaves
// (forgetSummary below). A fetch asked for the previous learner can
// land after the next has signed in, and this summary is not only the
// HUD's figures: hooks/useGuide reads `guided` off it to decide whether
// a gate has had its lesson. The wrong answer there costs a new
// learner the guide entirely.
let generation = 0
// Whether the LAST real fetch was refused. The store fails quiet by
// design (see fetchSummary), but a screen that draws a wait until the
// summary arrives needs to know when it never will — Settings would
// otherwise hold three dots forever over controls that still work.
let failed = false
const TTL_MS = 30_000
// The highest level whose 進級 this session has already announced. A
// review's POST is fire-and-forget, so a real fetch can land with the
// server's figures from before the gains still in flight and put the cache
// back under the threshold it had just crossed; the next gain then crosses
// it again, and the level-up played twice in a row for the same level.
// A level is told once: only a level above this one is a level-up.
// Cleared where the XP itself is wiped (resetCelebrated) or the account
// changes (forgetSummary).
let celebratedLevel = 0
// The TTL's fetch in flight, shared by every hook that mounts while it
// is out: a screen's first paint mounts several (the HUD, the stage,
// the guide), and each asked again -- four /api/profile at once on a
// first ride's boot, in the learner's six-at-a-time queue
// (core/concurrency.py) ahead of the screen's own requests.
// refreshSummary never shares it: it is called after a write, and an
// answer asked before the write is the stale one it exists to replace.
let inflight = null
const listeners = new Set()

function notify() {
  listeners.forEach(fn => fn())
}

function setCache(data, { real = false } = {}) {
  cache = data
  // Only a genuine backend fetch resets the TTL clock — an optimistic
  // bump must never postpone the next real fetch, or a wrong client-
  // side guess (see applyXpGain) could linger indefinitely.
  if (real) cacheAt = Date.now()
  notify()
}

function fetchSummary() {
  const gen = generation
  return supabase.auth.getSession()
    .then(({ data }) => {
      const session = data?.session
      if (!session) return Promise.reject()
      return apiFetch('/api/profile', session)
    })
    .then(r => (r.ok ? r.json() : Promise.reject()))
    .then(data => { if (gen === generation) { failed = false; setCache(data, { real: true }) } })
    // Silent fail — this is a background HUD element, not worth a
    // visible error state the way the full Profile screen's fetch is.
    // The flag is the one thing recorded, for useProfileSummaryState.
    .catch(() => { if (gen === generation) { failed = true; notify() } })
}

// Force a real refetch, bypassing the TTL. For the cases where the
// summary is known to be stale *now* rather than eventually — a
// settings change the pass prints, say — and waiting up to 30s for the
// TTL would leave every HUD on the old figures.
export function refreshSummary() {
  return fetchSummary()
}

function fetchIfStale() {
  if (inflight) return inflight
  const gen = generation
  inflight = fetchSummary().finally(() => { if (gen === generation) inflight = null })
  return inflight
}

/** The last summary, outside React: a screen drawing the whole of
 *  /api/profile (the Profile gate) starts from it (plan 292). */
export function peekSummary() {
  return cache
}

// Development only: the reward workbench (/dev/rewards) needs a
// summary to exist so the level HUD has something to report a gain
// against, and there is no session there to fetch one. Not a real
// fetch, so it never resets the TTL clock — the next consumer with a
// session still fetches the truth.
export function seedSummary(data) {
  celebratedLevel = 0
  setCache(data)
}

/** The learner's XP was wiped (Réglages › reset): their levels are earned
 *  again, and told again. */
export function resetCelebrated() {
  celebratedLevel = 0
}

/**
 * Drop the summary: the learner it describes has signed out.
 *
 * Signing out does not reload the page, so without this the next
 * account — a brand-new one, boarded a minute later — is drawn with
 * the last one's level and, worse, judged against the last one's
 * `guided` map for the whole of the TTL. See stores/account.js.
 */
export function forgetSummary() {
  generation += 1
  inflight = null
  cache = null
  cacheAt = 0
  failed = false
  celebratedLevel = 0
  notify()
}

export function useProfileSummary() {
  return useProfileSummaryState().summary
}

// The summary AND whether the fetch behind it failed, for a consumer
// that draws the wait (plan 067): `summary` null with `failed` false
// is "still coming", null with `failed` true is "not coming" — the
// screen shows its controls either way once it knows which.
export function useProfileSummaryState() {
  const [state, setState] = useState(() => ({ summary: cache, failed }))

  useEffect(() => {
    const sync = () => setState({ summary: cache, failed })
    listeners.add(sync)
    if (!cache || Date.now() - cacheAt >= TTL_MS) fetchIfStale()
    return () => { listeners.delete(sync) }
  }, [])

  return state
}

// Call right after a review response comes back (xp_earned, from
// either srs.review() or a card's precomputed review_preview) to
// move the ring/level bar immediately instead of waiting on the next
// cached fetch, and to find out whether this particular gain crosses
// into a new level.
//
// This deliberately does NOT take a `leveledUp`/`newLevel` from the
// caller anymore. A batch's review_preview (see srs.py's
// preview_reviews_bulk) computes those once, at batch-fetch time,
// against whatever the user's lifetime XP was *then* — the same
// stale baseline for every card in the batch (up to 10-25 of them).
// It has no way to know about any other card in that same batch
// that's already been rated since, because the actual review POST is
// fire-and-forget now and its response is never read. So a level-up
// reached through the *combined* XP of several reviews in a row —
// the normal case, not an edge case — never gets flagged true by any
// single card's own preview, and trusting it silently drops both the
// celebration toast and the level-bar update right when they should
// fire.
//
// `cache` is the one running total that's actually kept accurate
// across every gain (it's this very function that keeps it that
// way), so the threshold check belongs here, against the live cache,
// not against a number computed once at fetch time. `xpForNext` is
// walked forward in a loop (not a single if) in case one gain is
// large enough to cross more than one threshold at once.
export function applyXpGain({ amount }) {
  if (!cache || !amount) return { leveledUp: false, newLevel: cache?.level }

  let xp = cache.xp + amount
  let level = cache.level
  let xpPrevLevel = cache.xpPrevLevel
  let xpForNext = cache.xpForNext
  let leveledUp = false

  while (xpForNext != null && xp >= xpForNext) {
    level += 1
    xpPrevLevel = xpForNext
    xpForNext = xpThreshold(level + 1)
    leveledUp = true
  }

  // The bar still moves to the new level, but a level already announced
  // (the cache was put back by a stale fetch and crossed it again) is not
  // announced twice.
  if (leveledUp) {
    if (level > celebratedLevel) celebratedLevel = level
    else leveledUp = false
  }

  setCache({ ...cache, xp, level, xpPrevLevel, xpForNext })
  // What the next launch opens on with no connection (plan 371).
  moveKept('/api/profile', cache)
  return { leveledUp, newLevel: level }
}

// The streak the server has just counted (a cleared day, plan 250),
// moved in place until the next real fetch says it: the finish plays on
// Today, whose desk panel prints the summary's streak beside the rally
// that rolls to the answer's.
// 前回 (plan 291): the ride a Learn station has just boarded, set in
// place so the gate offers it again on the way back, before the next
// real fetch says the same (stores/learnRide.js).
export function applyLearnRide(ride) {
  if (!cache || !ride) return
  setCache({ ...cache, learnRide: ride })
}

export function applyStreak(streak) {
  if (!cache || !(streak > 0) || cache.streak === streak) return
  setCache({ ...cache, streak, streakLongest: Math.max(cache.streakLongest ?? 0, streak) })
  moveKept('/api/profile', cache)
}