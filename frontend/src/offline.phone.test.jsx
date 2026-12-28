import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { LangProvider } from './LangContext'
import fr from './locales/fr'
import './index.css'

// ── 離線 — what a phone says of it (plan 374, "the quiet one") ───────
// The top bar's word, the doors dimmed where they stand, the one sentence
// at the foot, and a page reached all the same. The device's days are
// played; whether the server is there is the real store's to say.
const HELD = { lanes: new Set(['vocab N5 vocab.flashcard.f2b']), games: new Set(['N5']) }
vi.mock('./stores/pack', async o => ({
  ...(await o()),
  usePackHolds: () => HELD,
  usePackState: () => ({ days: 7, cards: 325, wanted: 325, at: Date.now(), syncing: false }),
}))
vi.mock('./lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: null } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) } },
}))

const { Shell, StageFrame } = await import('./components/chrome/Shell')
const { ShutNote } = await import('./components/ui/UpdateToast')
const { SoloGames } = await import('./components/games/SoloGames')
const { heard, resetReach, unheard } = await import('./lib/reach')
const { returned, shutDoor } = await import('./stores/offlineWords')

const $ = s => document.querySelector(s)
let go

function Nav() {
  go = useNavigate()
  return null
}

const Page = () => <main id="main-content" className="the-page" data-at={useLocation().pathname} />

async function open(path) {
  localStorage.setItem('lang', 'fr')
  await render(
    <LangProvider>
      <MemoryRouter initialEntries={[path]}>
        <Nav />
        <ShutNote />
        <Routes>
          <Route element={<Shell />}>
            <Route path="/practice/games" element={<main id="main-content"><SoloGames /></main>} />
            <Route path="*" element={<Page />} />
          </Route>
          <Route element={<StageFrame />}>
            <Route path="/practice/games/:game/:level" element={<Page />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

// Said to the stores, and waited for on the screen: a route is a
// transition, so nothing here is timed.
const soon = check => vi.waitFor(check)
const word = () => $('.hud__goal')?.textContent ?? ''

beforeEach(() => {
  // The server is neither there nor gone by itself: each test says.
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})))
  resetReach()
})
afterEach(() => {
  resetReach()
  returned.hush()
  shutDoor.hush()
  vi.unstubAllGlobals()
})

describe('the top bar', () => {
  it('says it once, with the days in hand, in its own ink', async () => {
    await open('/learn')
    expect(word()).not.toContain('Hors ligne')
    unheard()
    await soon(() => expect(word()).toContain('Hors ligne · 7 jours'))
    expect($('.dock-note')).toBeNull()
    const said = $('[class*="hud__st--"]')
    const inkOf = el => getComputedStyle(el).getPropertyValue('--st-ink')
    const ink = inkOf(said)
    expect(ink).not.toBe('')
    said.className = said.className.replace('--offline', '--delayed')
    expect(inkOf(said)).not.toBe(ink)
  })

  it('and for a moment how many answers went up', async () => {
    await open('/learn')
    returned.say(12)
    await soon(() => expect(word()).toContain('De retour · 12 réponses envoyées'))
    returned.hush()
    await soon(() => expect(word()).not.toContain('De retour'))
  })
})

describe('a door that needs a connection', () => {
  const plates = () => [...document.querySelectorAll('.plate__head')]
  const shut = () => plates().filter(p => p.dataset.shut !== undefined).map(p => p.querySelector('.plate__title').textContent)
  it('is dimmed and says why, and the others open', async () => {
    await open('/practice/games')
    expect(shut()).toEqual([])
    unheard()
    // No deal of the cross at N3 on this device.
    await soon(() => expect(shut()).toEqual([fr.games.names.mystery, fr.games.names.shiritori, fr.games.names.cross]))
    const door = plates().find(p => p.textContent.includes('Shiritori'))
    expect(door.getAttribute('aria-disabled')).toBe('true')
    expect(door.disabled).toBe(false)
    door.click()
    await soon(() => expect($('.dock-note').textContent).toBe('Shiritori revient avec la connexion.'))
    // The note is this page's.
    go('/learn')
    await soon(() => expect($('.dock-note')).toBeNull())
    go('/practice/games')
    await soon(() => expect(shut()).toHaveLength(3))
    heard()
    await soon(() => expect(shut()).toEqual([]))
  })
})

describe('a page that needs one, reached without', () => {
  const sentence = () => $('.empty__msg')?.textContent
  it('says the sentence, with a way out, and opens by itself', async () => {
    await open('/learn')
    unheard()
    go('/practice/exam')
    await soon(() => expect(sentence()).toBe('L’examen blanc revient avec la connexion.'))
    expect($('.the-page')).toBeNull()
    expect($('h1').textContent).toBe(fr.examTitle)
    expect($('.stage__leave').textContent).toContain(fr.tabPractice)
    heard()
    await soon(() => expect($('.the-page')).not.toBeNull())
  })

  it('on the stage too', async () => {
    await open('/learn')
    unheard()
    go('/practice/games/shiritori/N4')
    await soon(() => expect(sentence()).toBe('Shiritori revient avec la connexion.'))
    go('/practice/games/crossword/N5')
    await soon(() => expect($('.the-page')).not.toBeNull())
  })

  it('stays as it is when the connection goes under it', async () => {
    await open('/practice/exam')
    heard()   // it has had something
    unheard()
    await soon(() => expect(word()).toContain('Hors ligne'))
    expect($('.the-page')).not.toBeNull()
    // Left and come back to, it is a page reached without.
    go('/learn')
    await soon(() => expect($('.the-page').dataset.at).toBe('/learn'))
    go('/practice/exam')
    await soon(() => expect(sentence()).toBeTruthy())
  })
})
