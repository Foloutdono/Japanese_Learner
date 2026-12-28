// ── 机 — what a run's head on the desk says (plan 370) ─────────────
// The figures of components/study/RunHead.jsx that are worked out rather
// than read: a deck by its three stages, and how long what is left will take.

const STAGES = [['new', 'progressNew'], ['learning', 'progressLearning'], ['mastered', 'progressMastered']]

/** A deck's stages, first to last, each `{ stage, label, count }`; null for
 *  a run with no deck to count. */
export function deckShares(stats) {
  if (!stats?.total) return null
  return STAGES.map(([stage, label]) => ({ stage, label, count: stats[stage] ?? 0 }))
}

/** Minutes the cards left will take at the pace of this run: null until it
 *  has a pace (a minute, and three cards), and when nothing is left. */
export function runMinutesLeft(tally, left, now) {
  if (!tally?.startedAt || !(left > 0) || tally.reviewed < 3) return null
  const elapsed = now - tally.startedAt
  if (elapsed < 60000) return null
  return Math.max(1, Math.round((left * elapsed) / tally.reviewed / 60000))
}
