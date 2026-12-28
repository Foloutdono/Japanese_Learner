import { describe, expect, it } from 'vitest'
import { ROUTES } from '../lib/routePattern'
import { OFFERED, OFFLINE_GAMES } from './games'
import { shutBy, shutLine } from './doors'
import fr from '../locales/fr'
import en from '../locales/en'
import es from '../locales/es'
import id from '../locales/id'

// ── Which pages a device opens with no connection (plan 374) ─────────
// Every address the app declares is on one side or the other: a new
// screen is written here with the side it is on, and what it needs.

const HELD = { lanes: new Set(['vocab N5 vocab.flashcard.f2b']), games: new Set(['N5']), desk: false }

// What opens: the day, and what is drawn as it was last read.
const OPEN = [
  '/', '/app', '/today', '/today/run', '/today/clear', '/ride', '/ride/intro', '/ride/cards', '/ride/reading',
  '/learn', '/learn/kana', '/learn/kana/:set', '/learn/vocab', '/learn/vocab/levels', '/learn/vocab/:level',
  '/learn/kanji', '/learn/kanji/levels', '/learn/kanji/:level', '/learn/grammar', '/learn/grammar/:level',
  '/practice', '/practice/games', '/dictionary',
  '/profile', '/profile/stats', '/profile/tickets', '/profile/recap',
  '/profile/settings', '/profile/settings/:page',
]
const SHUT = {
  exam: ['/practice/exam', '/practice/exam/:examId', '/practice/exam/:examId/results'],
  mode: ['/learn/kana/:set/:mode', '/learn/vocab/:level/:mode', '/learn/kanji/:level/:mode', '/learn/grammar/:level/:mode'],
  tiers: ['/learn/vocab/tiers', '/learn/vocab/tier/:tier', '/learn/vocab/tier/:tier/:mode',
    '/learn/kanji/tiers', '/learn/kanji/tier/:tier', '/learn/kanji/tier/:tier/:mode'],
  themes: ['/learn/vocab/themes', '/learn/vocab/theme/:theme', '/learn/vocab/theme/:theme/:mode',
    '/learn/vocab/theme/:theme/level/:themeLevel', '/learn/vocab/theme/:theme/level/:themeLevel/:mode'],
  radicals: ['/learn/kanji/radicals', '/learn/kanji/radical/:radical', '/learn/kanji/radical/:radical/:mode'],
  basics: ['/learn/basics', '/learn/basics/:unit'],
  decks: ['/learn/decks', '/learn/decks/:deck_id', '/learn/decks/:deck_id/study', '/learn/decks/:deck_id/study/:mode'],
  library: ['/learn/decks/library', '/learn/decks/library/:deck_id'],
  game: ['/practice/games/:game/:level'],
  duels: ['/duel/new', '/duel/:id', '/profile/duels', '/profile/duels/friends', '/profile/duels/board'],
  analyzer: ['/dictionary/analyzer'],
  board: ['/profile/banzuke'],
  ...Object.fromEntries(['reading', 'translation', 'comprehension', 'dictation', 'composition', 'conversation', 'speaking', 'drill']
    .map(p => [p, ROUTES.filter(r => r === `/practice/${p}` || r.startsWith(`/practice/${p}/`))])),
}

describe('a page with no connection', () => {
  it('has a side for every address the app declares', () => {
    expect([...OPEN, ...Object.values(SHUT).flat()].sort()).toEqual([...ROUTES].sort())
  })
  it.each(OPEN)('%s opens', path => { expect(shutBy(path, HELD)).toBeNull() })
  it.each(Object.entries(SHUT).flatMap(([need, paths]) => paths.map(p => [p, need])))('%s needs %s', (path, need) => {
    expect(shutBy(path, HELD)?.id).toBe(need)
  })

  it('opens the run the coming days ride, and no other', () => {
    expect(shutBy('/learn/vocab/N5/vocab.flashcard.f2b', HELD)).toBeNull()
    expect(shutBy('/learn/vocab/N4/vocab.flashcard.f2b', HELD)).toMatchObject({ id: 'mode' })
    expect(shutBy('/learn/vocab/N5/vocab.flashcard.b2f?x=1', HELD)).toEqual({ id: 'mode', mode: 'vocab.flashcard.b2f' })
    expect(shutBy('/learn/kanji/N5/vocab.flashcard.f2b', HELD)).toMatchObject({ id: 'mode' })
  })

  it('opens the four games where there are deals', () => {
    for (const game of Object.keys(OFFERED)) {
      expect(shutBy(`/practice/games/${game}/N5`, HELD) === null, game).toBe(OFFLINE_GAMES.includes(game))
      expect(shutBy(`/practice/games/${game}/N3`, HELD)).toEqual({ id: 'game', game })
    }
  })

  it('opens the hall on the desk, for the games in it', () => {
    expect(shutBy('/profile/duels', { ...HELD, desk: true })).toBeNull()
    expect(shutBy('/profile/duels/board', { ...HELD, desk: true })).toMatchObject({ id: 'duels' })
  })
})

describe('the one sentence', () => {
  it('names what comes back, in every language', () => {
    expect(shutLine({ id: 'game', game: 'shiritori' }, fr)).toBe('Shiritori revient avec la connexion.')
    expect(shutLine({ id: 'duels' }, fr)).toBe('Les duels reviennent avec la connexion.')
    expect(shutLine({ id: 'mode', mode: 'vocab.flashcard.b2f' }, fr)).toMatch(/^.+ revient avec la connexion\.$/)
    for (const t of [fr, en, es, id]) {
      for (const need of Object.keys(SHUT)) {
        const line = shutLine({ id: need, game: need === 'game' ? 'mystery' : undefined, mode: need === 'mode' ? 'vocab.flashcard.b2f' : undefined }, t)
        expect(line).not.toContain('undefined')
      }
    }
  })
})
