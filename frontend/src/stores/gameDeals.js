import { apiJson } from '../lib/api'
import { get, put, remove, removeUnder } from '../lib/device/db'
import { OFFLINE_GAMES } from '../domain/games'

// ── 遊び — the games a device plays by itself (plan 374) ─────────────
// A few deals of the four games that ask the dictionary nothing, at every
// level, beside the coming days (stores/pack.js, which says whose they
// are and when to ask): GET /api/offline/games, a level at a time, a row
// a level, and one small row saying which are here. A deal is played in
// its turn, and played out they come round again; a level played from is
// asked for again with the next connection.

export const DEAL_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1']
const KEEP_MS = 7 * 86_400_000    // past it the words met since are worth a new deal

const indexKey = (owner, lang) => `${owner} deals ${lang}`
const rowKey = (owner, lang, level) => `${owner} games ${lang} ${level}`

/** The levels whose deals are here, and when they were asked for: 0 for
 *  one played from since. */
export const dealtLevels = async (owner, lang) => new Map(Object.entries(await get('pack', indexKey(owner, lang)) ?? {}))
const keepLevels = (owner, lang, dealt) => put('pack', indexKey(owner, lang), Object.fromEntries(dealt))

/** The levels to ask for, again or for the first time. */
export const staleDeals = (dealt, now) => DEAL_LEVELS.filter(level => !(now - (dealt.get(level) ?? 0) < KEEP_MS))

/** Ask for one level's deals and keep them. `dealt` is moved with them. */
export async function askDeals(session, owner, lang, level, dealt) {
  const got = await apiJson(`/api/offline/games?level=${level}&lang=${lang}`, session)
  if (!got?.games) return
  await put('pack', rowKey(owner, lang, level), { games: got.games, turns: {} })
  dealt.set(level, Date.now())
  await keepLevels(owner, lang, dealt)
}

/** The next deal of a game, or null when none is here. */
export async function takeDeal(owner, lang, game, level, dealt) {
  if (!OFFLINE_GAMES.includes(game) || !dealt.has(level)) return null
  const row = await get('pack', rowKey(owner, lang, level))
  const deals = row?.games?.[game]
  if (!deals?.length) return null
  const turn = row.turns[game] ?? 0
  dealt.set(level, 0)
  put('pack', rowKey(owner, lang, level), { ...row, turns: { ...row.turns, [game]: turn + 1 } })
  keepLevels(owner, lang, dealt)
  return deals[turn % deals.length]
}

/** The karuta of a level, for the clips of the words it says. */
export const karutaOf = async (owner, lang, level) => (await get('pack', rowKey(owner, lang, level)))?.games?.karuta ?? []

export async function dropDeals(owner, lang) {
  await removeUnder('pack', `${owner} games ${lang} `)
  await remove('pack', indexKey(owner, lang))
}
