import { CHAIN, clock } from '../../domain/games'

/** A game's best, as its plate and its sheet print it. */
export function bestLine(game, best, g) {
  if (game === 'crossword') return clock(best)
  if (game === 'mystery') return `${best}/6`
  if (game === 'karuta') return g.points(best)
  return `${best}/${CHAIN}`
}
