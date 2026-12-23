import { createRemoteStore } from './remote'

// ── 遊び — the solo games' records, shared (plan 358) ──────────────
// The best at each game and level, and the day's word played, read by
// the Practice gate's Play side (components/games/SoloGames). They change
// when a game ends and the learner comes back to the plates, so every
// visit asks again and draws the last answer meanwhile.
const store = createRemoteStore('/api/games', { ttlMs: 0 })

export function useGameRecords() {
  return store.use().data?.records ?? null
}

/** The learner these belong to has signed out (stores/account). */
export function forgetGameRecords() {
  store.forget()
}
