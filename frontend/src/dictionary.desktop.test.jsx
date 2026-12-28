import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — the dictionary's dock on the desk (plan 114) ────────────
// On a phone the entry is a sheet that is opened and closed. On the desk
// the dock is the catalogue's standing companion: open from the first
// frame on the page's first row, following every collection and search,
// with no ✕ — and a door in the entry opens INTO the dock (the lookup
// sheet's own body), so nothing is covered and the catalogue never
// moves. ←/→ walk the dock along the tiles. The phone's half is
// deskfree.phone.test.jsx and DictionaryScreen.browser.test.

const KANJI = {
  type: 'kanji', kanji: '駅', kana: 'エキ・えき', meaning: 'station', level: 'N5',
  status: { status: 'learning' },
  readings: [{ reading: 'エキ', words: [{ kanji: '駅員', kana: 'えきいん', meaning: 'station staff' }] }],
  vocab_examples: [{ kanji: '駅員', kana: 'えきいん', meaning: 'station staff' }],
}
const VOCAB = {
  type: 'vocab', kanji: '電車', kana: 'でんしゃ', meaning: 'electric train', level: 'N5',
  status: { status: 'new' }, furigana: [{ text: '電車', reading: 'でんしゃ' }],
  kanji_parts: [{ char: '電', reading: 'でん', meaning: 'electricity' }],
  senses: [], examples: [],
}
const BY_TERM = {
  '電': { type: 'kanji', kanji: '電', kana: 'デン', meaning: 'electricity', level: 'N5', status: { status: 'new' } },
}
const ROWS = [KANJI, VOCAB, { type: 'kanji', kanji: '山', kana: 'サン・やま', meaning: 'mountain', level: 'N5', status: { status: 'new' } }]

vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(),
  apiJson: vi.fn(async () => ({ decks: [] })),
  apiJsonWithTimeout: vi.fn(), apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
vi.mock('./lib/audio', async o => ({ ...(await o()), playUi: vi.fn(), playClick: vi.fn(), speakJapanese: vi.fn() }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { default: DictionaryScreen } = await import('./screens/DictionaryScreen')
const { apiFetch } = await import('./lib/api')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))

beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockImplementation(async path => ({
    ok: true, status: 200,
    json: async () => {
      const p = String(path)
      if (p.startsWith('/api/dictionary/radicals')) return { groups: [] }
      if (p.startsWith('/api/dictionary?')) {
        const term = new URLSearchParams(p.split('?')[1]).get('q')
        if (term && BY_TERM[term]) return { results: [BY_TERM[term]], total: 1, has_more: false }
        return { results: ROWS, total: ROWS.length, has_more: false }
      }
      return {}
    },
  }))
})

// What arrives settles first, so a test measures where a page lands,
// not where it is on the way.
// (Short ones only: a looping animation's `finished` never settles.)
const landed = () => Promise.all(document.getAnimations()
  .filter(a => {
    const end = a.effect?.getComputedTiming().endTime
    return Number.isFinite(end) && end <= 2000
  })
  .map(a => a.finished.catch(() => {})))

async function mount(entry = '/dictionary') {
  const screen = await render(
    <LangProvider>
      <MemoryRouter initialEntries={[entry]}>
        <div className="phone phone--desk">
          <div className="phone__content">
            <Routes><Route path="/dictionary" element={<DictionaryScreen session={{}} />} /></Routes>
          </div>
        </div>
      </MemoryRouter>
    </LangProvider>
  )
  await settle(250)
  await landed()
  return screen
}

const headword = () => {
  const w = document.querySelector('.desk-tome__b .desk-lemma__word')?.cloneNode(true)
  w?.querySelectorAll('rt').forEach(rt => rt.remove())
  return w?.textContent
}

describe('the dictionary on the desk: two pages of one book (plan 370)', () => {
  it('is open from the first frame, the words on the left page and the entry on the right', async () => {
    await mount()
    expect(headword()).toBe('駅')
    const [a, b, book] = ['.desk-tome__a', '.desk-tome__b', '.desk-tome'].map(q => document.querySelector(q).getBoundingClientRect())
    // The two pages go into the fold in one shade, so it is a hollow in one
    // sheet and not an edge between two.
    const shades = ['.desk-tome__a', '.desk-tome__b'].map(q => getComputedStyle(document.querySelector(q)).backgroundImage.match(/linear-gradient\((?:270|90)deg, (rgba?\([^)]*\))/)[1])
    expect(shades[0]).toBe(shades[1])
    expect(Math.abs(b.left - a.right)).toBeLessThanOrEqual(1)
    expect(b.width).toBeGreaterThan(a.width)
    expect(a.top).toBe(b.top)
    expect(a.height).toBe(b.height)
    // Each page scrolls its own, and the book ends in the window.
    for (const page of document.querySelectorAll('.desk-tome > *')) expect(getComputedStyle(page).overflowY).toBe('auto')
    expect(book.bottom).toBeLessThanOrEqual(innerHeight)
    // A standing companion, not a panel that was opened: nothing closes it.
    const labels = [...document.querySelectorAll('.desk-tome__b button')].map(b => b.getAttribute('aria-label'))
    expect(labels.filter(l => /fermer|close/i.test(l ?? ''))).toEqual([])
  })

  it('names itself once, the field beside its name, and leaves the analyser to the rail', async () => {
    await mount()
    expect([...document.querySelectorAll('h1')]).toHaveLength(1)
    const [name, field] = ['.desk-head__name', '.desk-head .desk-ask-word input'].map(q => document.querySelector(q).getBoundingClientRect())
    expect(field.left).toBeGreaterThan(name.right)
    expect(document.querySelector('.anl-door')).toBeNull()
    // The collections, then the levels, each a quiet line of words.
    const groups = [...document.querySelectorAll('.desk-ways > *')]
    expect(groups).toHaveLength(2)
    expect(groups[0].querySelector('[aria-pressed="true"], [aria-checked="true"], [aria-current]')).not.toBeNull()
  })

  it('shows the word that is chosen', async () => {
    await mount()
    ;[...document.querySelectorAll('.desk-word')].find(c => c.textContent.includes('電車')).click()
    await settle()
    expect(headword()).toBe('電車')
  })

  it('opens a door on the entry\'s page, and steps back out of it', async () => {
    await mount()
    ;[...document.querySelectorAll('.desk-word')].find(c => c.textContent.includes('電車')).click()
    await settle()
    document.querySelector('.desk-tome__b .dict-word').click()
    await settle(250)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(headword()).toBe('電')
    // Escape steps out of the door, back to the entry it was opened from.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(headword()).toBe('電車')
    // And never empties the dock.
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle()
    expect(headword()).toBe('電車')
  })

  it('walks the words with ← and →', async () => {
    await mount()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await settle()
    expect(headword()).toBe('電車')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    await settle()
    expect(headword()).toBe('山')
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await settle()
    expect(headword()).toBe('電車')
  })

  it('walks nothing under a dialog, nor on the browser\'s Back chord (plan 123)', async () => {
    await mount()
    const dialog = document.createElement('div')
    dialog.setAttribute('aria-modal', 'true')
    document.body.appendChild(dialog)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    await settle()
    dialog.remove()
    expect(headword()).toBe('駅')
    const back = new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true, bubbles: true, cancelable: true })
    window.dispatchEvent(back)
    await settle()
    expect(back.defaultPrevented).toBe(false)
    expect(headword()).toBe('駅')
  })
})

describe('the search key', () => {
  it('lands in the field when the rail\'s "/" brought the learner here', async () => {
    await mount({ pathname: '/dictionary', state: { focusSearch: true } })
    expect(document.activeElement?.tagName).toBe('INPUT')
    expect(document.activeElement.closest('.dictionary')).not.toBeNull()
  })

  it('does not take the focus on an ordinary arrival', async () => {
    await mount()
    expect(document.activeElement?.tagName).not.toBe('INPUT')
  })
})

// ── plan 120 — every reading, in the entry's own place ──
// On a phone "+N" opens the kanji's readings in a sheet over the entry.
// On the desk the entry stands in a column, and a door in it opens in
// that column: the list takes the entry's place, and ✕ or Esc steps
// back to the entry with the focus on the door again. Inside a lookup
// that is itself a dialog, the same holds and Esc peels only the list.
// The phone's side is deskfree.phone.
describe('the readings on the desk', () => {
  const escape = () => (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
  )

  it('open on the entry\'s page, in its place, and step back to it', async () => {
    await mount()
    const door = document.querySelector('.desk-tome__b .dict-plate__more')
    expect(door.hasAttribute('aria-haspopup')).toBe(false)
    door.click()
    await settle()
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    const list = document.querySelector('.desk-tome__b .desk-readings')
    expect(list).not.toBeNull()
    expect(list.getAttribute('aria-label')).toContain('駅')
    expect(list.querySelector('.dict-readings__glyph').textContent).toBe('駅')
    expect(list.querySelector('.dict-rd__yomi').textContent).toBe('エキ')
    expect(document.querySelector('.desk-tome__b .desk-lemma__word')).toBeNull()
    expect(list.contains(document.activeElement)).toBe(true)
    // The catalogue is untouched beside it.
    expect(document.querySelectorAll('.desk-words .desk-word').length).toBe(3)

    escape()
    await settle()
    expect(document.querySelector('.desk-readings')).toBeNull()
    expect(document.querySelector('.desk-tome__b .desk-lemma__word').textContent).toBe('駅')
    expect(document.activeElement).toBe(document.querySelector('.desk-tome__b .dict-plate__more'))
  })

  it('open in a lookup dialog\'s own place, and Esc peels only the list', async () => {
    const { DictionaryLookupSheet } = await import('./components/dictionary/DictionaryDetail')
    const onClose = vi.fn()
    await render(
      <LangProvider>
        <DictionaryLookupSheet term="駅" category="kanji" session={{}} onClose={onClose} />
      </LangProvider>
    )
    await settle(250)
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')
    dialog.querySelector('.dict-plate__more').click()
    await settle()
    expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1)
    expect(dialog.querySelector('.desk-readings .dict-readings')).not.toBeNull()

    escape()
    await settle()
    expect(onClose).not.toHaveBeenCalled()
    expect(dialog.querySelector('.desk-readings')).toBeNull()
    expect(dialog.querySelector('.dict-plate__word').textContent).toBe('駅')

    escape()
    await settle()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

// ── plan 123, P15 — the words walked by key ──
// One tab stop, the open word; the arrows walk the list and open the
// word they land on, so the ring and the entry agree; ↓ from the search
// field steps in on the open word.
describe('the catalogue walked by key (plan 123)', () => {
  const tiles = () => [...document.querySelectorAll('.desk-words > .desk-word')]
  it('is one tab stop, walked a word at a time, the entry following', async () => {
    await mount()
    expect(tiles().filter(t => t.tabIndex === 0)).toEqual([tiles()[0]])
    expect(tiles()[0].getAttribute('aria-current')).toBe('true')
    const search = document.querySelector('.desk-ask-word input')
    search.focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(tiles()[0])
    await userEvent.keyboard('{ArrowRight}')
    await settle()
    // One tile, not two: the page's own ←/→ did not walk it again.
    expect(document.activeElement).toBe(tiles()[1])
    expect(headword()).toBe('電車')
    await userEvent.keyboard('{Home}')
    await settle()
    expect(document.activeElement).toBe(tiles()[0])
    await userEvent.keyboard('{ArrowDown}')
    await settle()
    // A row each: ↓ is the next word.
    expect(document.activeElement).toBe(tiles()[1])
    expect(tiles().filter(t => t.tabIndex === 0)).toEqual([document.activeElement])
  })
})


// ── plan 123, P18 — the focus and the scroll through a door ──
// A door in the dock unmounts with the entry it belongs to: the focus
// fell to the page's body and the entry came back at its top. The door
// has the focus again on the way back, the entry scrolled where it was.
describe('a door in the dock, and back', () => {
  it('gives the focus back to the door, and the entry its scroll', async () => {
    await mount()
    ;[...document.querySelectorAll('.desk-word')].find(c => c.textContent.includes('電車')).click()
    await settle()
    const dock = document.querySelector('.desk-tome__b')
    // Short enough to scroll, whatever the entry holds.
    dock.style.maxHeight = '160px'
    dock.scrollTop = 60
    await settle(60)
    const read = dock.scrollTop
    expect(read).toBeGreaterThan(0)
    dock.querySelector('.dict-word').focus({ preventScroll: true })
    await userEvent.keyboard('{Enter}')
    await settle(250)
    expect(headword()).toBe('電')
    expect(dock.contains(document.activeElement)).toBe(true)
    await userEvent.keyboard('{Escape}')
    await settle()
    expect(headword()).toBe('電車')
    expect(document.activeElement).toBe(dock.querySelector('.dict-word'))
    expect(dock.scrollTop).toBe(read)
  })

  // The place is read as the door is pressed: noted on the scroll event
  // alone, a door pressed before the next frame came back at the top.
  it('keeps the place of a scroll the page has not drawn yet', async () => {
    await mount()
    ;[...document.querySelectorAll('.desk-word')].find(c => c.textContent.includes('電車')).click()
    await settle()
    const dock = document.querySelector('.desk-tome__b')
    dock.style.maxHeight = '160px'
    dock.scrollTop = 60
    dock.querySelector('.dict-word').click()
    await settle(250)
    expect(headword()).toBe('電')
    await userEvent.keyboard('{Escape}')
    await settle()
    expect(headword()).toBe('電車')
    expect(dock.scrollTop).toBe(60)
  })
})


// ── plan 370 — the entry on its page ──
// The entry is a page of a book: headed by its meaning, what a learner
// does with it beside the name, where they stand under it, then its own
// matter, with no plate, no band and no box around a part.
describe('the entry on its page (plan 370)', () => {
  const word = (kanji, kana, meaning, furigana) => ({ kanji, kana, meaning, level: 'N5', furigana })
  const DO = {
    type: 'kanji', kanji: '土', kana: 'ド・ト・つち', word_reading: 'つち', meaning: 'sol; terre; terrain; Turquie', level: 'N5',
    stroke_count: 3, radical: 32, radical_glyph: '土', radical_name: 'つち', svg_url: '/kanjivg/0571f.svg',
    status: { status: 'learning', total_reviews: 12, correct_reviews: 10, accuracy: 83, due: false, interval_days: 6, next_review: '2026-09-28T09:00:00+00:00' },
    app_card: { source: 'kanji', level: 'N5', raw_id: 'kanji_N5_土' },
    vocab_examples: [
      word('土曜日', 'どようび', 'samedi', [{ text: '土', reading: 'ど' }, { text: '曜', reading: 'よう' }, { text: '日', reading: 'び' }]),
      word('土地', 'とち', 'parcelle de terrain', [{ text: '土', reading: 'と' }, { text: '地', reading: 'ち' }]),
      word('土', 'つち', 'terre, sol', [{ text: '土', reading: 'つち' }]),
      word('土曜', 'どよう', 'samedi', [{ text: '土', reading: 'ど' }, { text: '曜', reading: 'よう' }]),
    ],
    readings: [{ reading: 'ド', words: [] }, { reading: 'ト', words: [] }, { reading: 'つち', words: [] }],
  }
  const serve = rows => apiFetch.mockImplementation(async path => ({
    ok: true, status: 200,
    json: async () => (String(path).startsWith('/api/dictionary/radicals')
      ? { groups: [{ stroke_count: 1, radicals: [{ number: 1, char: '一', kanji_count: 32 }] }] }
      : { results: rows, total: rows.length, has_more: false }),
  }))
  const page = () => document.querySelector('.desk-tome__b')
  const boxOf = q => page().querySelector(q).getBoundingClientRect()

  it('opens on the glyph, its meaning beside it, what the learner has done under them, and no plate', async () => {
    serve([DO, KANJI])
    await mount()
    ;[...document.querySelectorAll('.desk-word')].find(c => c.textContent.includes('土')).click()
    await settle()
    expect(page().querySelector('.dict-plate')).toBeNull()
    const [glyph, head, record] = ['.desk-lemma__word', '.desk-lemma__means', '.desk-owncard'].map(boxOf)
    expect(head.left).toBeGreaterThan(glyph.right)
    expect(record.top).toBeGreaterThanOrEqual(glyph.bottom - 1)
    // The other meanings follow the first, and nothing is said twice.
    expect(page().querySelector('.desk-lemma__means').textContent).toMatch(/^sol$/i)
    expect(page().querySelector('.desk-lemma__also').textContent).toContain('terrain')
    expect(page().querySelectorAll('.dict-word')).toHaveLength(4)
  })

  it('keeps the entry\'s page under a search, and gives the whole spread to the radical index', async () => {
    serve([DO, KANJI])
    await mount()
    // The search's answer is held until the page has been read while it
    // loads.
    let answer
    const served = apiFetch.getMockImplementation()
    apiFetch.mockImplementation(async (path, ...rest) => (
      new URLSearchParams(String(path).split('?')[1]).get('q') === 'z'
        ? { ok: true, status: 200, json: () => new Promise(r => { answer = r }) }
        : served(path, ...rest)))
    const input = document.querySelector('.desk-ask-word input')
    input.focus()
    await userEvent.fill(input, 'z')
    await expect.poll(() => typeof answer).toBe('function')
    // The entry is gone while the page loads; its page is not.
    expect(headword()).toBeUndefined()
    expect(page()).not.toBeNull()
    answer({ results: [DO, KANJI], total: 2, has_more: false })
    await settle(600)
    await userEvent.fill(input, '')
    await settle(600)

    document.querySelector('.dict-radical-toggle').click()
    await settle()
    expect(document.querySelector('.desk-tome--whole')).not.toBeNull()
    expect(page()).toBeNull()
    expect(Math.round(document.querySelector('.desk-tome__a').getBoundingClientRect().width))
      .toBe(Math.round(document.querySelector('.desk-tome').getBoundingClientRect().width))
  })

  it('says on one page that nothing was found', async () => {
    serve([])
    await mount()
    expect(document.querySelector('.desk-tome--whole')).not.toBeNull()
    expect(page()).toBeNull()
    expect(document.querySelector('.desk-tome__a').textContent.trim()).not.toBe('')
  })
})

// The grammar collection is the same book: the points a row each, the
// point's lesson its page. Points: the catalogue's own payloads for は,
// 〜てください and 〜なければなりません.
describe('a grammar point on its page (plan 370)', () => {
  const serveGrammar = async () => {
    const { default: POINTS } = await import('./testing/grammarPoints.json')
    apiFetch.mockImplementation(async () => ({
      ok: true, status: 200, json: async () => ({ results: POINTS, total: POINTS.length, has_more: false }),
    }))
  }
  const open = pattern => [...document.querySelectorAll('.desk-word')]
    .find(c => c.querySelector('.desk-word__jp').textContent.trim() === pattern).click()
  const box = sel => document.querySelector(sel).getBoundingClientRect()

  it('lists the points a row each, the pattern over its gloss and the level at the end', async () => {
    await serveGrammar()
    await mount('/dictionary?category=grammar')
    const row = document.querySelector('.desk-word')
    const [jp, means, end] = ['.desk-word__jp', '.desk-word__means', '.desk-word__end'].map(q => row.querySelector(q).getBoundingClientRect())
    expect(means.top).toBeGreaterThanOrEqual(jp.bottom - 1)
    expect(end.left).toBeGreaterThan(means.right - 1)
    const rows = [...document.querySelectorAll('.desk-word')].map(r => r.getBoundingClientRect())
    expect(new Set(rows.map(r => Math.round(r.left))).size).toBe(1)
  })

  it('keeps a pattern on one line, however long, inside its page', async () => {
    await serveGrammar()
    await mount('/dictionary?category=grammar')
    for (const pattern of ['〜てください', '〜なければなりません']) {
      open(pattern)
      await settle()
      const word = document.querySelector('.desk-tome__b .desk-lemma__word')
      expect(word.getBoundingClientRect().height, pattern).toBeLessThan(2 * parseFloat(getComputedStyle(word).fontSize))
      expect(word.getBoundingClientRect().right, pattern).toBeLessThanOrEqual(box('.desk-tome__b').right)
    }
  })

  it('sets the learner\'s record before the lesson, and the lesson\'s formula on one line', async () => {
    await serveGrammar()
    await mount('/dictionary?category=grammar')
    open('〜てください')
    await settle()
    const record = box('.desk-tome__b .desk-owncard')
    expect(record.bottom).toBeLessThanOrEqual(box('.desk-tome__b .gl-body').top + 1)
    const pieces = [...document.querySelectorAll('.desk-tome__b .gl-formula > *')].map(el => el.getBoundingClientRect())
    expect(Math.max(...pieces.map(p => p.top)) - Math.min(...pieces.map(p => p.top))).toBeLessThan(pieces[0].height)
  })

  // Plan 146: the order the phone reads -- the lesson's sections, then
  // the sentences, then the rivals, each the page's width.
  it('sets the lesson down the page: the rule, the sentences, the rivals', async () => {
    await serveGrammar()
    await mount('/dictionary?category=grammar')
    const [rule, sentences, rivals] = ['rule', 'examples', 'compare'].map(k => box(`.desk-tome__b .gl-sec--${k}`))
    expect(Math.round(sentences.left)).toBe(Math.round(rule.left))
    expect(sentences.top).toBeGreaterThan(rule.bottom)
    expect(rivals.top).toBeGreaterThanOrEqual(sentences.bottom - 1)
  })
})

// ── plan 128 — the kana charts ──
// The owner's pick of four: every chart at once, three columns, each
// cell marked with where the learner stands on its kana -- no chart's
// mark, no tally, no summary -- on the book's wide page, the kana's short
// entry on the narrow one. On this lane, the narrowest desk, the columns
// wrap; on a wider one they stand in one row inside the window
// (dictionary.wide). Rows: the catalogue's own kana, with a learner who
// has mastered the vowels and か行 and is learning さ行 (katakana: the
// vowels, and カ行 in progress).
describe('the kana charts (plan 128)', () => {
  const serveKana = async () => {
    const { default: KANA } = await import('./testing/kanaRows.json')
    apiFetch.mockImplementation(async path => ({
      ok: true, status: 200,
      json: async () => {
        const rows = KANA[new URLSearchParams(String(path).split('?')[1] ?? '').get('category')] ?? []
        return { results: rows, total: rows.length, has_more: false }
      },
    }))
  }
  const cell = kana => [...document.querySelectorAll('.syllabary-cell--kana')]
    .find(c => c.querySelector('.syllabary-cell__char').textContent === kana)
  const tablesPerColumn = () => [...document.querySelectorAll('.syllabary-col')]
    .map(c => c.querySelectorAll('.syllabary-table').length)
  // A token's colour as the browser resolves it.
  const ink = name => {
    const probe = document.createElement('span')
    probe.style.color = `var(${name})`
    document.body.appendChild(probe)
    const color = getComputedStyle(probe).color
    probe.remove()
    return color
  }

  it('stands every chart unmarked in three columns on the wide page, the entry on the narrow one', async () => {
    await serveKana()
    await mount('/dictionary?category=hiragana')
    const [charts, entry] = ['.desk-tome--chart > .desk-tome__a', '.desk-tome__b'].map(q => document.querySelector(q).getBoundingClientRect())
    expect(charts.width).toBeGreaterThan(entry.width)
    // 五十音 | 濁音 and 長音 | 拗音.
    expect(tablesPerColumn()).toEqual([1, 2, 1])
    expect(document.querySelectorAll('.syllabary-col')[2].querySelector('.syllabary-table--narrow')).not.toBeNull()
    // No chart's mark on the desk; each grid keeps its name.
    expect(document.querySelector('.dictionary .dict-mark')).toBeNull()
    const names = [...document.querySelectorAll('.syllabary-table')].map(t => t.getAttribute('aria-label'))
    expect(names).toHaveLength(4)
    expect(names.every(Boolean)).toBe(true)
  })

  it('marks where the learner stands on each kana', async () => {
    await serveKana()
    await mount('/dictionary?category=hiragana')
    // The edge is a gauge now (plan 147): the stage's ink from its start,
    // filled as far as the card has come. Its ink is the gradient's first.
    const edge = c => getComputedStyle(c, '::after').backgroundImage.match(/(?:rgba?|color)\([^)]*\)/)?.[0]
    expect(cell('か').classList.contains('syllabary-cell--mastered')).toBe(true)
    expect(edge(cell('か'))).toBe(ink('--state-mastered'))
    expect(cell('さ').classList.contains('syllabary-cell--learning')).toBe(true)
    expect(edge(cell('さ'))).toBe(ink('--state-learning'))
    // A kana not yet met: no stage, and its kana in the secondary ink.
    const untouched = cell('な')
    expect(untouched.className).not.toMatch(/syllabary-cell--(learning|mastered)/)
    expect(getComputedStyle(untouched.querySelector('.syllabary-cell__char')).color).toBe(ink('--text-secondary'))
    expect(getComputedStyle(cell('か').querySelector('.syllabary-cell__char')).color).toBe(ink('--text-primary'))
  })

  it('puts katakana\'s long bar under 五十音 and its borrowed sounds under 濁音', async () => {
    await serveKana()
    await mount('/dictionary?category=katakana')
    expect(tablesPerColumn()).toEqual([2, 2, 1])
    const [main] = document.querySelectorAll('.syllabary-col')
    expect(main.querySelectorAll('.syllabary-table')[1].textContent).toContain('アー')
    expect(cell('カ').classList.contains('syllabary-cell--learning')).toBe(true)
  })
})
