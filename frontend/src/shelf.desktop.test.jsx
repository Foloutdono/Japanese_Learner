import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route, useLocation, useNavigationType } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — the library's shelf beside a deck; Browse beside the cards ──
// (plan 115). On a phone a published deck is a screen of its own, and
// the shelf is gone while it is read; on the desk the shelf stays — its
// search, its narrowing, its paging — and the open deck stands beside
// it, drawn from its shelf row at once. A deck's Browse opens in the
// deck page's slot rather than over the page -- its second column until
// plan 154 stood the page itself beside the shelf -- the deck's
// platforms are asked for once, and an empty deck says so once. The
// phone's side is deskfree.phone.

vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn() }))
vi.mock('./lib/track', () => ({ track: vi.fn() }))
vi.mock('./stores/boarding', () => ({ board: commit => commit() }))
vi.mock('./stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 0, by_source: {}, lanes: [], next_due: null }, failed: false }),
  refreshToday: vi.fn(), seedTodaySummary: vi.fn(),
}))

const LISTED = [
  { id: 1, name: 'Voyage au Japon', type: 'vocab', card_count: 40, author: 'Mei', followers: 3, description: 'Les mots du train.' },
  { id: 2, name: 'Kanji du métro', type: 'kanji', card_count: 18, author: 'Haruto', followers: 0 },
  { id: 3, name: 'Cuisine', type: 'vocab', card_count: 25, author: 'Aiko', followers: 1 },
]
// The library's three sections beside the list (plan 132).
const HOME = {
  featured: LISTED[0],
  following: [
    { id: 7, name: 'Genki I', type: 'vocab', card_count: 312, author: 'mika', new_cards: 12 },
    { id: 8, name: 'Mots de l’anime', type: 'standard', card_count: 64, author: 'kenta', new_cards: 0 },
  ],
  published: [{ id: 9, name: 'Kanji de la cuisine', type: 'kanji', card_count: 32, followers: 14, weeks: [0, 1, 1, 2, 2, 3, 2, 3] }],
}
const full = d => ({ ...d, followed: false, preview: [{ id: 1, front: '駅', kana: 'えき', back: 'gare' }] })
let slowDeck = null
const apiJson = vi.fn()
const apiFetch = vi.fn()
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: (...a) => apiFetch(...a),
  apiJson: (...a) => apiJson(...a),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const wait = ms => new Promise(r => setTimeout(r, ms))
beforeEach(() => {
  slowDeck = null
  apiFetch.mockReset()
  apiFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ decks: [] }) }))
  apiJson.mockReset()
  apiJson.mockImplementation(async url => {
    const u = String(url)
    if (u.startsWith('/api/decks/library?')) return { results: LISTED, total: LISTED.length, has_more: false, types: ['vocab', 'kanji'] }
    if (u === '/api/decks/library/home') return HOME
    const m = u.match(/^\/api\/decks\/library\/(\d+)\?lang=\w+$/)
    if (m) {
      if (Number(m[1]) === slowDeck) await wait(600)
      return full(LISTED.find(d => d.id === Number(m[1])))
    }
    return {}
  })
})

const { default: LibraryScreen } = await import('./screens/LibraryScreen')
const { default: DecksScreen } = await import('./screens/DecksScreen')
const { default: DeckDetailScreen } = await import('./screens/DeckDetailScreen')

const settle = (ms = 250) => new Promise(r => setTimeout(r, ms))
// The cards' staggered arrival (@keyframes arrive, a 10px rise) at its
// end: a test that reads where a card stands waits for it, not for a
// timer alone.
const landed = () => Promise.all(document.getAnimations()
  .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
  .map(a => a.finished.catch(() => {})))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const where = { path: null, type: null }
function Probe() {
  where.path = useLocation().pathname
  where.type = useNavigationType()
  return null
}

function mountLibrary(entry) {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={[entry]}>
        <div className="phone phone--desk">
          <div className="phone__content">
            <Routes>
              <Route path="/learn/decks" element={<DecksScreen session={{}} />} />
              <Route path="/learn/decks/library" element={<LibraryScreen session={{}} />} />
              <Route path="/learn/decks/library/:deck_id" element={<LibraryScreen session={{}} />} />
            </Routes>
          </div>
        </div>
        <Probe />
      </MemoryRouter>
    </LangProvider>
  )
}
const shelfCalls = () => apiJson.mock.calls.filter(([u]) => String(u).startsWith('/api/decks/library?')).length
const openName = () => $('.desk-split__list .lib-card[aria-current="page"] .platform-card__title')?.textContent

describe('the library on the desk', () => {
  it("is the Bibliothèque's page on the desk, beside the learner's shelf (plan 269)", async () => {
    await mountLibrary('/learn/decks/library')
    await settle(400)
    await landed()
    // The bare library is a page of the Bibliothèque now, and goes there.
    expect(where.path).toBe('/learn/decks')
    expect(where.type).toBe('REPLACE')
    const list = $('.desk-split--library > .desk-split__list').getBoundingClientRect()
    const page = $('.desk-split--library > .desk-split__page').getBoundingClientRect()
    expect(page.left).toBeGreaterThan(list.right)
    // The console heads the page, then the two sections, then the shelf.
    const catalogue = $('.lib-catalogue')
    expect(catalogue.firstElementChild.classList.contains('console')).toBe(true)
    const heads = $$('.lib-home .gate-panel__head .plate__title').map(h => h.textContent)
    // Abonnements is the shelf beside, so it is not drawn a second time.
    expect(heads).toEqual(['À la une', 'Tes publications'])
    // À la une: the rule's deck at a glance, three of its cards as tiles.
    expect($('.lib-home__featured .deck-preview__name').textContent).toBe('Voyage au Japon')
    expect($('.lib-home__featured .deck-sample__jp').textContent).toBe('駅')
    // Tes publications: the followers, and a bar a week, across the page.
    const mine = $('.lib-home__pair > .gate-panel .gate-row')
    expect(mine.textContent).toContain('14 abonnés')
    expect(mine.querySelectorAll('.lib-weeks > i')).toHaveLength(8)
    // The library's decks, one to a row, each a link to its page.
    const cards = $$('.lib-catalogue__grid > .lib-card')
    expect(cards.map(c => c.getAttribute('href'))).toEqual(LISTED.map(d => `/learn/decks/library/${d.id}`))
    const [a, b] = cards.map(c => c.getBoundingClientRect())
    expect(b.top).toBeGreaterThanOrEqual(a.bottom)
  })

  it('draws no Tes publications beside the shelf while there are none', async () => {
    apiJson.mockImplementation(async url => {
      const u = String(url)
      if (u.startsWith('/api/decks/library?')) return { results: LISTED, total: LISTED.length, has_more: false, types: ['vocab'] }
      if (u === '/api/decks/library/home') return { ...HOME, published: [] }
      return {}
    })
    await mountLibrary('/learn/decks')
    await settle(400)
    expect($$('.lib-home .gate-panel__head .plate__title').map(h => h.textContent)).toEqual(['À la une'])
    expect($('.lib-home__pair')).toBeNull()
  })

  it('hides the two sections while the console narrows the shelf', async () => {
    await mountLibrary('/learn/decks')
    await settle(400)
    expect($('.lib-home')).not.toBeNull()
    const field = $('.lib-catalogue .console input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'kanji')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await settle(500)
    expect($('.lib-home')).toBeNull()
    expect(apiJson.mock.calls.some(([u]) => String(u).includes('q=kanji'))).toBe(true)
  })

  it("opens a deck from the list in the sections' place, three cards as tiles over the list", async () => {
    await mountLibrary('/learn/decks/library/1')
    await settle(400)
    expect(openName()).toBe('Voyage au Japon')
    expect($('.lib-home')).toBeNull()
    expect($('.desk-shelf-page .deck-identity__name').textContent).toBe('Voyage au Japon')
    expect($('.desk-shelf-page .deck-sample__jp').textContent).toBe('駅')
    expect($('.desk-shelf-page .card-row__jp').textContent).toBe('駅')
  })

  it("opens already asked when the gate's search sends a term (plan 132)", async () => {
    await mountLibrary('/learn/decks/library?q=m%C3%A9tro')
    await settle(400)
    // Carried to the Bibliothèque with the term (plan 269).
    expect(where.path).toBe('/learn/decks')
    expect($('.lib-catalogue .console input').value).toBe('métro')
    expect(apiJson.mock.calls.some(([u]) => String(u).includes('q=m%C3%A9tro'))).toBe(true)
  })

  it('swaps the deck in place, the shelf asked for once and its search kept', async () => {
    await mountLibrary('/learn/decks/library/1')
    await settle(400)
    const field = $('.console input')
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    set.call(field, 'métro')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await settle(500)
    const asked = shelfCalls()

    // Each deck a link to its page (plan 117), so it opens in a tab too.
    const cards = $$('.desk-split__list .lib-card')
    expect(cards.every(c => c.tagName === 'A')).toBe(true)
    expect(cards[2].getAttribute('href')).toBe('/learn/decks/library/3')
    cards[2].click()
    await settle()
    expect(where.path).toBe('/learn/decks/library/3')
    expect(where.type).toBe('REPLACE')
    expect(openName()).toBe('Cuisine')
    expect($('.desk-shelf-page .deck-identity__name').textContent).toBe('Cuisine')
    expect($('.console input').value).toBe('métro')
    expect(shelfCalls()).toBe(asked)
    expect($('[role="dialog"]')).toBeNull()
  })

  it('draws a deck from its shelf row at once; only the preview waits', async () => {
    slowDeck = 2
    await mountLibrary('/learn/decks/library/1')
    await settle(400)
    $$('.desk-split__list .lib-card')[1].click()
    await settle(100)
    expect($('.desk-shelf-page .deck-identity__name').textContent).toBe('Kanji du métro')
    expect($('.desk-shelf-page .deck-identity__study').disabled).toBe(true)
    expect($('.desk-shelf-page .card-row')).toBeNull()
    await settle(800)
    expect($('.desk-shelf-page .deck-identity__study').disabled).toBe(false)
    expect($('.desk-shelf-page .card-row')).not.toBeNull()
  })
})

// ── The deck's page ──
const DECK = { id: 5, name: 'Mes mots', type: 'vocab', role: 'owner', card_count: 2 }
const CARDS = [
  { id: 11, origin: 'app', front: '駅', kana: 'えき', back: 'station', fields: {} },
  { id: 12, origin: 'app', front: '電車', kana: 'でんしゃ', back: 'train', fields: {} },
]
const ok = body => ({ ok: true, status: 200, json: async () => body })
function deckApi(cards) {
  apiFetch.mockReset()
  apiFetch.mockImplementation(async path => {
    const p = String(path)
    if (p === '/api/decks/structures') return ok({ structures: [{ key: 'vocab', fields: [] }] })
    if (p === '/api/decks/5') return ok({ ...DECK, card_count: cards.length })
    if (p.split('?')[0] === '/api/decks/5/cards') return ok({ cards })
    if (p === '/api/decks/5/modes') return ok({ modes: cards.length ? ['vocab.flashcard.f2b'] : [] })
    if (p.startsWith('/api/decks/5/browse')) return ok({ results: [{ raw_id: 'vocab_N5_水_みず', source: 'vocab', level: 'N5', front: '水', kana: 'みず', meaning: 'water', in_deck: false }] })
    return ok({})
  })
}
function mountDeck() {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={['/learn/decks/5']}>
        <div className="phone phone--desk">
          <div className="phone__content">
            <Routes><Route path="/learn/decks/:deck_id" element={<DeckDetailScreen session={{}} />} /></Routes>
          </div>
        </div>
      </MemoryRouter>
    </LangProvider>
  )
}
const modeCalls = () => apiFetch.mock.calls.filter(([p]) => p === '/api/decks/5/modes').length

describe('a deck\'s Browse on the desk', () => {
  it('opens in the slot, over the cards it adds to, and gives the slot back (plan 154)', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    expect(modeCalls()).toBe(1)
    const browse = addCards()
    browse.click()
    await settle(400)
    expect($('[role="dialog"]')).toBeNull()
    const dock = $('.desk-deck__slot .desk-browse')
    expect(dock).not.toBeNull()
    expect(document.activeElement).toBe(dock.querySelector('.browse-search-input'))
    expect(dock.querySelector('.browse-result-row__front').textContent).toBe('水')
    // Stacked: the meaning under the entry, not beside it.
    const entry = dock.querySelector('.browse-result-row__entry').getBoundingClientRect()
    const meaning = dock.querySelector('.browse-result-row__meaning').getBoundingClientRect()
    expect(meaning.top).toBeGreaterThanOrEqual(entry.bottom - 1)
    // Over the cards it adds to, in the page's one column.
    expect(dock.getBoundingClientRect().bottom).toBeLessThanOrEqual($('.dk-scroll > .dk-cards').getBoundingClientRect().top)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect($('.desk-browse')).toBeNull()
    expect($('.dk-gate')).not.toBeNull()
  })

  it('says an empty deck is empty once, in the page', async () => {
    deckApi([])
    await mountDeck()
    await settle(400)
    expect($$('.empty')).toHaveLength(1)
    expect($('.dk-scroll > .empty')).not.toBeNull()
  })
})

// ── plan 120 — More opens in the page; only its deletion asks ──
// More is a list of what can be done to the deck (on the desk, since
// plan 179, the library alone: adding, importing and exporting are the
// row of tools'), not a question, so on the desk it takes the deck page's
// slot (its column until plan 154) the way Browse does, taking turns
// with it. Deleting the deck is
// still asked, in a dialog of its own, as the follower's two
// irreversibles are. The phone's side is deskfree.phone.
const moreChip = () => $('.dk-head__more')
// Add cards, first in the row of tools over the cards (plan 179): Browse
// on a deck that browses the catalogue, else the card form.
const addCards = () => $('.dk-tools .dk-tool')
const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))

describe('a deck\'s More on the desk', () => {
  it('opens in the gate\'s place, pressed while it holds it, and gives it back', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    const more = moreChip()
    expect(more.hasAttribute('aria-haspopup')).toBe(false)
    more.focus()
    more.click()
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    const dock = $('.desk-deck > .desk-more')
    expect(dock).not.toBeNull()
    expect($('.dk-gate')).toBeNull()
    expect($('.desk-deck__slot')).toBeNull()
    // Under the head that opened it, over the row of tools.
    expect(dock.getBoundingClientRect().top).toBeGreaterThanOrEqual($('.dk-head').getBoundingClientRect().bottom)
    expect(dock.getBoundingClientRect().bottom).toBeLessThanOrEqual($('.dk-tools').getBoundingClientRect().top)
    expect(more.getAttribute('aria-pressed')).toBe('true')
    // The library, and the deletion a list of its own, arming the
    // dialog; import and export are the row of tools'.
    const lists = [...dock.querySelectorAll('.more-list')]
    expect(lists.map(l => [...l.querySelectorAll('.more-row__label')].map(r => r.textContent))).toEqual([['Publier dans la bibliothèque'], ['Supprimer le deck']])
    expect(lists[1].querySelector('.more-row--danger').getAttribute('aria-haspopup')).toBe('dialog')
    expect(dock.querySelector('.btn-primary--danger')).toBeNull()
    expect($$('.dk-tools .dk-tool').map(c => c.textContent)).toContain('Exporter')
    expect($('.desk-deck__study')).toBeNull()
    expect($('.dk-scroll > .dk-cards')).not.toBeNull()

    dock.querySelector('.desk-dock__head .dict-plate__btn').focus()
    escape()
    await settle()
    expect($('.desk-more')).toBeNull()
    expect(more.getAttribute('aria-pressed')).toBe('false')
    expect($('.dk-gate')).not.toBeNull()
    expect(document.activeElement).toBe(more)
  })

  it('takes turns with Browse in the one slot', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    moreChip().click()
    await settle()
    addCards().click()
    await settle(400)
    expect($('.desk-more')).toBeNull()
    expect($('.desk-deck__slot .desk-browse')).not.toBeNull()
    moreChip().click()
    await settle()
    expect($('.desk-browse')).toBeNull()
    expect($('.desk-deck > .desk-more')).not.toBeNull()
  })

  it('asks before deleting the deck, in a dialog over the dock', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    moreChip().click()
    await settle()
    $('.desk-more .more-row--danger').click()
    await settle()
    const dialog = $('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog.querySelector('.sheet__q')).not.toBeNull()
    expect(dialog.querySelector('.btn-primary--danger')).not.toBeNull()
    // Esc answers the question, not the dock under it.
    escape()
    await settle()
    expect($('[role="dialog"]')).toBeNull()
    expect($('.desk-more')).not.toBeNull()
    expect(apiFetch.mock.calls.some(([, , init]) => init?.method === 'DELETE')).toBe(false)
  })

  it('keeps a follower\'s "make it mine" a question', async () => {
    deckApi(CARDS)
    const answer = apiFetch.getMockImplementation()
    apiFetch.mockImplementation(async (path, ...rest) => (String(path) === '/api/decks/5'
      ? ok({ ...DECK, role: 'follower', author: 'Mei', card_count: CARDS.length })
      : answer(path, ...rest)))
    await mountDeck()
    await settle(400)
    expect(moreChip()).toBeNull()
    $$('.chip-row button')[0].click()
    await settle()
    expect($('[role="dialog"] .sheet__q')).not.toBeNull()
    expect($('[class*="desk-more"]')).toBeNull()
  })
})

// ── plan 123, P15 — the shelf walked from one tab stop ──
describe('the library\'s shelf walked by key (plan 123)', () => {
  it('is one tab stop, the open deck, walked with ↑/↓ and opened with Space', async () => {
    await mountLibrary('/learn/decks/library/1')
    await settle(400)
    const cards = () => $$('.desk-split__list .lib-card')
    expect(cards().filter(c => c.tabIndex === 0)).toEqual([cards()[0]])
    cards()[0].focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(cards()[1])
    await userEvent.keyboard(' ')
    await settle(300)
    expect(where.path).toBe('/learn/decks/library/2')
    expect(cards().filter(c => c.tabIndex === 0)).toEqual([cards()[1]])
  })
})


// ── plan 123, P18 — the column's doors ──
// One way in and out for every door the deck's column opens: the dock
// takes the focus (Browse's search, the form's first field, else its
// caption) and gives it back to the chip that opened it; the ✕ is the
// column's roundel; a lit chip pressed again gives the column back; the
// card form stands in a dock of its own and keeps a new card's draft;
// Browse's results are one tab stop walked with ↑/↓ and ticked on Space.
// `type`: a standard deck browses nothing, so its Add cards is the form.
function formApi(type = 'vocab') {
  deckApi(CARDS)
  const answer = apiFetch.getMockImplementation()
  apiFetch.mockImplementation(async (path, ...rest) => {
    const p = String(path)
    if (p === '/api/decks/5') return ok({ ...DECK, type, card_count: CARDS.length })
    if (p === '/api/decks/structures') return ok({ structures: [{ key: type, fields: [{ key: 'front', required: true }, { key: 'back', required: true }] }] })
    if (p.startsWith('/api/decks/5/browse')) {
      return ok({ results: ['水', '火', '木', '金'].map((w, i) => ({ raw_id: `v${i}`, source: 'vocab', level: 'N5', front: w, kana: w, meaning: w, in_deck: i === 1 })) })
    }
    return answer(path, ...rest)
  })
}

describe('the column\'s doors (plan 123, P18)', () => {
  it('gives the focus back to Browse\'s chip, and closes with the column\'s own ✕', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    const browse = addCards()
    browse.focus()
    browse.click()
    await settle(400)
    const dock = $('.desk-browse')
    expect(document.activeElement).toBe(dock.querySelector('.browse-search-input'))
    const x = dock.querySelector('.desk-dock__head .dict-plate__btn')
    expect(x.getAttribute('aria-keyshortcuts')).toBe('Escape')
    expect(x.title).toMatch(/\((Esc|Échap)\)$/)
    // The ✕ is the one close: no footer Close in the dock.
    expect(dock.querySelector('.import-footer__cancel')).toBeNull()
    escape()
    await settle()
    expect($('.desk-browse')).toBeNull()
    expect(document.activeElement).toBe(browse)
  })

  it('lands on More\'s caption, so the next Tab is the dock\'s', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    moreChip().click()
    await settle()
    expect(document.activeElement).toBe($('.desk-more h2'))
    await userEvent.keyboard('{Tab}')
    expect(document.activeElement).toBe($('.desk-more .dict-plate__btn'))
  })

  it('gives the column back when a lit chip is pressed again', async () => {
    deckApi(CARDS)
    await mountDeck()
    await settle(400)
    for (const open of [() => addCards(), moreChip]) {
      open().click()
      await settle(300)
      expect(open().getAttribute('aria-pressed')).toBe('true')
      open().click()
      await settle(300)
      expect(open().getAttribute('aria-pressed')).toBe('false')
      expect($('.desk-dock')).toBeNull()
      expect($('.dk-gate')).not.toBeNull()
    }
  })

  it('stands the card form in a dock, its first field focused, and keeps a new card\'s draft', async () => {
    formApi('standard')
    await mountDeck()
    await settle(400)
    const add = addCards
    await userEvent.click(add())
    await settle(300)
    const dock = $('.desk-deck__slot .desk-cardform')
    expect(dock).not.toBeNull()
    expect(dock.querySelector('h2').textContent).toMatch(/nouvelle carte|new card/i)
    expect(dock.querySelector('.form__label')).toBeNull()
    const [front] = dock.querySelectorAll('input')
    expect(document.activeElement).toBe(front)
    await userEvent.keyboard('犬')
    // Esc in the filled field leaves the field; the next closes the dock.
    await userEvent.keyboard('{Escape}')
    await settle()
    expect($('.desk-cardform')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    await settle()
    expect($('.desk-cardform')).toBeNull()
    expect(document.activeElement).toBe(add())
    // Add again: the draft as it was left.
    add().click()
    await settle(300)
    expect($('.desk-cardform input').value).toBe('犬')
    // The lit Add, pressed again, gives the column back -- and keeps it.
    add().click()
    await settle(300)
    expect($('.desk-cardform')).toBeNull()
    add().click()
    await settle(300)
    expect($('.desk-cardform input').value).toBe('犬')
    // Cancel is the one that lets it go.
    $$('.desk-cardform .btn-secondary').find(b => /annuler|cancel/i.test(b.textContent)).click()
    await settle(300)
    add().click()
    await settle(300)
    expect($('.desk-cardform input').value).toBe('')
  })

  it('walks Browse\'s results with ↑/↓ from the search, one stop, and ticks on Space', async () => {
    formApi()
    await mountDeck()
    await settle(400)
    addCards().click()
    await settle(500)
    const rows = () => $$('.desk-browse .browse-result-row')
    expect(rows().filter(r => r.tabIndex === 0)).toEqual([rows()[0]])
    expect(rows()[1].hasAttribute('tabindex')).toBe(false)
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(rows()[0])
    await userEvent.keyboard('{ArrowDown}')
    // The row already in the deck is passed over.
    expect(document.activeElement).toBe(rows()[2])
    await userEvent.keyboard(' ')
    expect(rows()[2].getAttribute('aria-checked')).toBe('true')
    expect(rows().filter(r => r.tabIndex === 0)).toEqual([rows()[2]])
    expect($('.desk-browse .import-footer__submit').disabled).toBe(false)
  })
})
