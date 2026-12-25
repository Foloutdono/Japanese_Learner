import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, cleanup } from 'vitest-browser-react'
import { page, userEvent } from 'vitest/browser'
import { LangProvider } from '../../LangContext'
// The rules asserted below only exist once the real sheet is loaded —
// same explicit import every style-asserting browser test carries.
import '../../index.css'

// ── 見出し語 — the entry, as a plate ──────────────────────────
// The detail panel is the catalogue's plate at reading size: reading
// over headword over plain-language caption, 辞書's pigment as its
// stripe, and a body of blocks that name themselves. These tests pin
// the things DESIGN.md decides and a screenshot cannot: that the
// registers are there, that no block prints a heading, that every
// lattice divides its content, that the pigment is 辞書's wherever the
// panel opens, that the plate stays put while the body scrolls, and
// that the same panel is the whole screen on a phone and a column
// beside the catalogue on a desktop.

vi.mock('../../lib/audio', async o => ({ ...(await o()), speakJapanese: vi.fn(), playKana: vi.fn(), playUi: vi.fn() }))
vi.mock('../../lib/api', () => ({
  apiFetch: vi.fn(),
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error {},
}))

// The native shell's one build-time knob (lib/origin, ADR 0008), stubbed
// to a sentinel origin so an assertion below can tell a backend path
// that was resolved against it from a bare one. Inside the WebView that
// difference is the whole bug: its own origin serves the bundle and
// nothing else. The literal is repeated rather than read from
// SHELL_ORIGIN because vi.mock is hoisted above every declaration.
vi.mock('../../lib/origin', () => ({
  API_ORIGIN: 'https://shell.test',
  api: path => 'https://shell.test' + path,
}))
const SHELL_ORIGIN = 'https://shell.test'

// LangContext fetches the content maps on mount; the stroke sheet
// fetches its KanjiVG file. Both offline here — the sheet gets a
// two-stroke stand-in so the lattice's first cell holds a drawing.
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 109 109"><g stroke="#000" fill="none"><path d="M20,54 L89,54"/><path d="M54,20 L54,89"/></g></svg>'
globalThis.fetch = vi.fn(async url => ({
  ok: true, status: 200,
  json: async () => ({}),
  text: async () => (String(url).includes('kanjivg') ? SVG : ''),
}))

const { DictionaryDetail, DictionaryLookupSheet } = await import('./DictionaryDetail')
const { speakJapanese, playKana } = await import('../../lib/audio')
const { apiFetch, apiJson } = await import('../../lib/api')
const { forgetCachedJson } = await import('../../lib/cachedJson')
const { clearLookupCache } = await import('../../lib/dictionaryLookup')

const settle = (ms = 60) => new Promise(r => setTimeout(r, ms))

// Resolve a token expression to the colour or length Chromium computes
// for it, so an assertion compares two computed values and never a
// hand-copied constant.
function probe(prop, expr, host = document.body) {
  const el = document.createElement('div')
  el.style[prop] = expr
  host.appendChild(el)
  const v = getComputedStyle(el)[prop]
  el.remove()
  return v
}

// ── Fixtures, shaped like routes/dictionary.py's payloads ──────
const KANJI = {
  type: 'kanji', kanji: '木', kana: 'モク・ボク・き・こ-', meaning: 'tree; wood',
  stroke_count: 4, radical: 75, level: 'N5', svg_url: '/kanjivg/06728.svg',
  // The radical as content/radical_info.py knows it, not as a filing
  // number (plan 089), and the app card both the ＋ and the review
  // action write against.
  radical_glyph: '木', radical_name: 'き',
  app_card: { source: 'kanji', level: 'N5', raw_id: 'kanji_N5_木' },
  status: {
    status: 'learning', total_reviews: 14, correct_reviews: 12, accuracy: 86,
    interval_days: 7, next_review: '2026-09-12T08:00:00Z', due: true,
  },
  vocab_examples: [
    { kanji: '木曜日', kana: 'もくようび', meaning: 'Thursday', level: 'N5',
      furigana: [{ text: '木', reading: 'もく' }, { text: '曜', reading: 'よう' }, { text: '日', reading: 'び' }] },
    { kanji: '木材', kana: 'もくざい', meaning: 'lumber, timber, wood', level: 'N2',
      furigana: [{ text: '木', reading: 'もく' }, { text: '材', reading: 'ざい' }] },
    { kanji: '木', kana: 'き', meaning: 'tree, shrub, bush', level: 'N5',
      furigana: [{ text: '木', reading: 'き' }] },
    { kanji: '植木', kana: 'うえき', meaning: 'garden shrubs, trees, potted plant', level: 'N1',
      furigana: [{ text: '植', reading: 'うえ' }, { text: '木', reading: 'き' }] },
  ],
}
// study/kanji_words.py's grouping: every reading in the deck's order,
// each with the words that use it — ボク and こ~ have none in the deck.
KANJI.readings = [
  { reading: 'ボク', words: [] },
  { reading: 'モク', words: [KANJI.vocab_examples[0], KANJI.vocab_examples[1]] },
  { reading: 'き', words: [KANJI.vocab_examples[2], KANJI.vocab_examples[3]] },
  { reading: 'こ~', words: [] },
]

// 龒 as routes/dictionary.py serves it out of the pool half: KANJIDIC2
// gives it a radical, a stroke count and four readings but no meaning in
// any language (2,724 of its 13,108 characters carry none), and KanjiVG
// has no diagram for it. Both absences at once, which is the common case
// — a character rare enough to have no gloss is rare enough to have no
// stroke sheet either.
const POOL_KANJI = {
  type: 'kanji', kanji: '龒', kana: 'リュウ・リョウ・ロウ・た.つ', meaning: '',
  stroke_count: 21, radical: 212, level: null, svg_url: null,
  radical_glyph: '竜', radical_name: 'りゅう',
  app_card: null, readings: [], vocab_examples: [],
  status: { status: 'not_started', total_reviews: 0, correct_reviews: 0, accuracy: null, interval_days: null, next_review: null, due: false },
}

const VOCAB = {
  type: 'vocab', kanji: '食べる', kana: 'たべる', meaning: 'to eat', level: 'N5',
  furigana: [{ text: '食', reading: 'た' }, { text: 'べる' }],
  app_card: { source: 'vocab', level: 'N5', raw_id: 'vocab_N5_食べる_たべる' },
  // The characters the word is written with, each with the reading it
  // takes HERE and its own gloss (routes/dictionary.py's _word_kanji).
  kanji_parts: [{ char: '食', reading: 'た', meaning: 'eat, food' }],
  senses: [
    { number: 1, glossary: 'to eat',
      tags: [{ code: 'v1', label: 'v1', tooltip: 'Ichidan verb' }, { code: 'vt', label: 'vt', tooltip: 'transitive verb' }] },
    { number: 2, glossary: 'to live on (e.g. a salary), to live off, to subsist on',
      tags: [{ code: 'v1', label: 'v1', tooltip: 'Ichidan verb' }] },
  ],
  examples: [
    { jp: '朝ご飯を食べました。', en: 'I ate breakfast.', sense_number: 1,
      segments: [{ text: '朝', reading: 'あさ' }, { text: 'ご' }, { text: '飯', reading: 'はん' }, { text: 'を' },
        { text: '食', reading: 'た', highlight: true }, { text: 'べました', highlight: true }, { text: '。' }] },
    { jp: '何を食べたい？', en: 'What do you want to eat?', sense_number: 7,
      segments: [{ text: '何', reading: 'なに' }, { text: 'を' }, { text: '食', reading: 'た', highlight: true }, { text: 'べたい？', highlight: true }] },
  ],
  status: { status: 'not_started', total_reviews: 0, correct_reviews: 0, accuracy: null, interval_days: null, next_review: null, due: false },
}

const KANA = {
  type: 'hiragana', kana: 'あ', romaji: 'a', meaning: 'a', level: 'Hiragana', group: 'vowels',
  svg_url: '/kanjivg/03042.svg',
  // The two facts a kana row had none of before plan 089, and which is
  // why its lattice was one full-width sheet of washi and nothing else.
  stroke_count: 3, twin: 'ア',
  app_card: { source: 'kana', level: 'hiragana_basic', raw_id: 'kana_あ' },
  status: { status: 'mastered', total_reviews: 40, correct_reviews: 39, accuracy: 98, interval_days: 60, next_review: '2026-11-01T08:00:00Z', due: false },
  // study/kana_words.py's rows: the reading, the written form behind
  // it, no alignment — the word that begins with the kana first, the
  // one that merely contains it last.
  vocab_examples: [
    { kanji: '朝', kana: 'あさ', meaning: 'morning', level: 'N5' },
    { kanji: '青', kana: 'あお', meaning: 'blue', level: 'N5' },
    { kanji: '', kana: 'あそこ', meaning: 'over there', level: 'N5' },
    { kanji: '場合', kana: 'ばあい', meaning: 'situation, case', level: 'N3' },
  ],
}

// A JMdict-pool word: no level, kana-only headword, no alignment.
const JMDICT = {
  type: 'vocab', kanji: '', kana: 'お疲れ様でした', meaning: 'thank you for your hard work', level: null,
  // A pool row's card (plan 148): a vocab deck takes it, with no level,
  // and `pool` keeps "review this card" off it.
  app_card: { source: 'vocab', level: null, raw_id: 'vocab_jmdict_4242', pool: true }, kanji_parts: [],
  furigana: [], senses: [{ number: 1, glossary: 'thank you for your hard work', tags: [{ code: 'exp', label: 'exp', tooltip: 'expression' }] }],
  examples: [],
  status: { status: 'not_started', total_reviews: 0, correct_reviews: 0, accuracy: null, interval_days: null, next_review: null, due: false },
}

const NAV = () => ({
  onClose: vi.fn(), onRadicalClick: vi.fn(), onKanjiClick: vi.fn(),
  onVocabClick: vi.fn(), onKanaClick: vi.fn(), onReview: vi.fn(),
})

// Rendered inside the dock the dictionary screen puts it in, so the
// shell's pigment and geometry are the real ones. `width` stands in
// for the dock's own flex basis at the widths where it is a column.
async function renderEntry(entry, handlers = NAV(), { width = 400 } = {}) {
  const screen = await render(
    <LangProvider>
      <aside className="dict-dock" style={width ? { width } : undefined}>
        <DictionaryDetail entry={entry} {...handlers} />
      </aside>
    </LangProvider>
  )
  await settle()
  return { screen, root: screen.container, ...handlers }
}

beforeEach(async () => {
  holdStill()
  // Both caches are module state and keep an answer for the file: a
  // kanji's share of JMdict (cachedJson, kept forever) and a looked-up
  // entry (dictionaryLookup). Without this, a test that asks the backend
  // for 木 is answered by whichever test asked first.
  forgetCachedJson()
  clearLookupCache()
  localStorage.setItem('lang', 'en')
  document.documentElement.setAttribute('data-theme', 'dark')
  await page.viewport(1300, 900)
})
// Unmount between tests: with globals off, vitest-browser-react leaves
// every container in the page, and a page that grows a scrollbar is
// ten pixels narrower than the viewport the geometry below measures.
afterEach(async () => {
  await cleanup()
  vi.mocked(speakJapanese).mockClear()
  vi.mocked(playKana).mockClear()
  // The lane's files share one origin, so the language this file sets
  // must not leak into a suite that reads the French default.
  localStorage.removeItem('lang')
  document.documentElement.removeAttribute('data-theme')
})

// A ruby's base text without its annotation, so a highlighted 食べました
// is compared to what a reader sees, not to '食た'.
const baseText = el => [...el.querySelectorAll('rt')].reduce((s, rt) => s.replace(rt.textContent, ''), el.textContent)
// The viewport as laid out, which is what `position: fixed; inset: 0`
// spans: the sheet's `html { scrollbar-gutter: stable }` reserves a
// classic scrollbar's 10px in headless Chromium, and clientWidth does
// not subtract it. A phone's overlay scrollbar reserves nothing.
const vw = () => document.documentElement.getBoundingClientRect().width
const vh = () => window.innerHeight

// Geometry is read at rest: the shells arrive with a 260ms rise and
// the words a 150ms slide, and a rect taken mid-flight is not a layout.
const STILL = '*,*::before,*::after{animation:none!important;transition:none!important}'
function holdStill() {
  let st = document.getElementById('dict-test-still')
  if (!st) {
    st = document.createElement('style')
    st.id = 'dict-test-still'
    document.head.appendChild(st)
  }
  st.textContent = STILL
}

describe('the plate — three registers, a seal, a level, two ghosts', () => {
  it('sets a kanji as a specimen glyph with its 音/訓 readings above and its first gloss beneath', async () => {
    const { root } = await renderEntry(KANJI)
    const word = root.querySelector('.dict-plate__word')
    expect(word.tagName).toBe('H2')
    expect(word.textContent).toBe('木')
    expect(word.getAttribute('lang')).toBe('ja')
    // The lone character takes the specimen rung — the one above the nine.
    expect(getComputedStyle(word).fontSize).toBe(probe('fontSize', 'var(--fs-specimen-word)'))
    expect(getComputedStyle(word).fontFamily).toBe(probe('fontFamily', 'var(--font-jp)'))

    // Two of the four readings: the first on'yomi and the first kun'yomi,
    // each behind its 音/訓 mark, and a door carrying the count left out.
    const yomi = [...root.querySelectorAll('.dict-plate__yomi')]
    expect(yomi.map(el => el.querySelector('.dict-kind').textContent)).toEqual(['音', '訓'])
    expect(yomi.map(el => el.textContent.replace(/^[音訓]/, ''))).toEqual(['モク', 'き'])
    const door = root.querySelector('.dict-plate__more')
    expect(door.textContent).toBe('+2')
    expect(door.getAttribute('aria-expanded')).toBe('false')
    expect(door.getAttribute('aria-label')).toBe('All readings')

    // 木's glosses are the plate's caption, every one of them, set as a
    // line to read (plan 235): the body prints no gloss line under it,
    // so the meaning is said once, where the word is.
    expect(root.querySelector('.dict-plate__caption').textContent).toBe('Tree·wood')
    expect(root.querySelector('.dict-gloss')).toBeNull()

    expect(root.querySelector('.dict-plate__level').textContent).toBe('N5')
    // The stage is the word the study card carries, not a hanko.
    const mark = root.querySelector('.dict-plate__marks .stage-mark--learning')
    expect(mark.textContent).toBe('In progress')
    expect(getComputedStyle(mark).position).toBe('static')
    expect(root.querySelector('.stage-badge')).toBeNull()
  })

  it('reads a word through its furigana, at the display rung', async () => {
    const { root } = await renderEntry(VOCAB)
    const word = root.querySelector('.dict-plate__word')
    expect(word.querySelectorAll('ruby')).toHaveLength(1)
    expect(word.querySelector('rt').textContent).toBe('た')
    expect(getComputedStyle(word).fontSize).toBe(probe('fontSize', 'var(--fs-display)'))
    // A word with senses is defined by the body, its first sense at the
    // lead rung; the plate names it and does not say it again (plan 235).
    expect(root.querySelector('.dict-plate__caption')).toBeNull()
    const first = root.querySelector('.dict-sense__gloss')
    expect(first.textContent).toBe('To eat')
    expect(getComputedStyle(first).fontSize).toBe(probe('fontSize', 'var(--fs-lead)'))
    // Not yet studied says so in a word, rather than saying nothing.
    expect(root.querySelector('.dict-plate__marks .stage-mark--new').textContent).toBe('New')
    // A word has no readings row and no door.
    expect(root.querySelector('.dict-plate__readings')).toBeNull()
    // No kana line: the reading already rides on the word.
    expect(root.querySelector('.dict-plate__reading')).toBeNull()
  })

  it('gives a kana its romaji as the caption, no readings block and no level', async () => {
    const { root } = await renderEntry(KANA)
    expect(root.querySelector('.dict-plate__word').textContent).toBe('あ')
    expect(root.querySelector('.dict-plate__caption').textContent).toBe('a')
    expect(root.querySelector('.dict-plate__readings')).toBeNull()
    // "Hiragana" is the backend's level slot for kana, not a JLPT level.
    expect(root.querySelector('.dict-plate__level')).toBeNull()
    expect(root.querySelector('.stage-mark--mastered').textContent).toBe('Mastered')
  })

  it('steps a long expression down one rung and prints no level for a JMdict word', async () => {
    const { root } = await renderEntry(JMDICT)
    const word = root.querySelector('.dict-plate__word')
    expect(word.textContent).toBe('お疲れ様でした')
    expect(getComputedStyle(word).fontSize).toBe(probe('fontSize', 'var(--fs-heading)'))
    expect(root.querySelector('.dict-plate__level')).toBeNull()
  })

  it('shows a word its kana when the alignment came back empty', async () => {
    const { root } = await renderEntry({ ...VOCAB, furigana: [] })
    expect(root.querySelector('.dict-plate__word ruby')).toBeNull()
    expect(root.querySelector('.dict-plate__reading').textContent).toBe('たべる')
  })

  it('speaks the reading and closes from the two ghosts', async () => {
    const { root, onClose } = await renderEntry(KANJI)
    const [speak, close] = root.querySelectorAll('.dict-plate__btn')
    expect(speak.getAttribute('aria-label')).toBe('Listen')
    expect(close.getAttribute('aria-label')).toBe('Close')
    speak.click()
    expect(speakJapanese).toHaveBeenCalledWith(KANJI.kana)
    close.click()
    expect(onClose).toHaveBeenCalledTimes(1)
    // Ghosts: a ring and the ambient ink, never a filled disc.
    expect(getComputedStyle(speak).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    expect(getComputedStyle(speak).borderTopWidth).toBe('1px')
  })

  it('plays a kana the deck\'s own clip rather than synthesizing it (plan 121)', async () => {
    // ウォ's romaji is を's; its clip is its own.
    const { root } = await renderEntry({ ...KANA, kana: 'ウォ', romaji: 'wo', sound: 'wo_foreign', type: 'katakana' })
    root.querySelector('.dict-plate__btn').click()
    expect(playKana).toHaveBeenCalledWith('wo_foreign')
    expect(speakJapanese).not.toHaveBeenCalled()
  })
})

describe('the body — blocks that name themselves', () => {
  it('prints no heading below the plate; every block carries its name for a screen reader instead', async () => {
    for (const entry of [KANJI, VOCAB, KANA, JMDICT]) {
      const { root, screen } = await renderEntry(entry)
      expect(root.querySelectorAll('h1, h3, h4, h5, h6')).toHaveLength(0)
      expect(root.querySelectorAll('h2')).toHaveLength(1)
      const blocks = [...root.querySelectorAll('.dict-block')]
      expect(blocks.length).toBeGreaterThan(0)
      for (const b of blocks) expect(b.getAttribute('aria-label')).toBeTruthy()
      // None of the retired labels survive as text.
      expect(root.textContent).not.toMatch(/JMdict|Stroke order|Card stats|Made of these kanji|Used in these words/)
      await screen.unmount()
    }
  })

  it('lists a word\'s senses under tabular numerals in the entry ink, nests its sentences, and floats the orphan', async () => {
    const { root } = await renderEntry(VOCAB)
    const senses = root.querySelectorAll('.dict-sense')
    expect(senses).toHaveLength(2)
    expect([...root.querySelectorAll('.dict-senses .dict-sense__n')].map(n => n.textContent)).toEqual(['1', '2'])
    expect([...senses[0].querySelectorAll('.dict-tag')].map(t => t.textContent)).toEqual(['v1', 'vt'])
    expect(senses[0].querySelector('.dict-sense__gloss').textContent).toBe('To eat')
    // Sense 1's sentence sits under sense 1; the sentence for a sense
    // JMdict did not list floats to the examples block with its numeral.
    expect(senses[0].querySelectorAll('.dict-ex')).toHaveLength(1)
    expect(senses[1].querySelectorAll('.dict-ex')).toHaveLength(0)
    const flat = root.querySelector('.dict-examples')
    expect(flat.querySelectorAll('.dict-ex')).toHaveLength(1)
    expect(flat.querySelector('.dict-ex__n').textContent).toBe('7')
    expect(flat.querySelector('.dict-ex__tr').textContent).toBe('What do you want to eat?')
    // The headword is picked out of the sentence in the same ink as the numerals.
    const hls = [...senses[0].querySelectorAll('.dict-ex__hl')]
    expect(hls.map(baseText).join('')).toBe('食べました')
    const hl = hls[0]
    const n = root.querySelector('.dict-sense__n')
    const ink = probe('color', 'color-mix(in srgb, var(--line-jisho) 60%, var(--text-primary))')
    expect(getComputedStyle(n).color).toBe(ink)
    expect(getComputedStyle(hl).color).toBe(ink)
    expect(getComputedStyle(hl).backgroundColor).toBe('rgba(0, 0, 0, 0)')
  })

  it('prints a kanji\'s glosses on its plate, all of them, and no gloss line under it', async () => {
    const { root, screen } = await renderEntry(KANJI)
    const caption = root.querySelector('.dict-plate__caption')
    expect(caption.textContent).toBe('Tree·wood')
    // A line to read at the lead rung, not an uppercase label.
    expect(getComputedStyle(caption).fontSize).toBe(probe('fontSize', 'var(--fs-lead)'))
    expect(getComputedStyle(caption).textTransform).toBe('none')
    expect(root.querySelector('.dict-gloss')).toBeNull()
    expect(root.querySelector('section[aria-label="Meaning"]')).toBeNull()
    await screen.unmount()
    const one = await renderEntry({ ...KANJI, meaning: 'tree' })
    expect(one.root.querySelector('.dict-plate__caption').textContent).toBe('Tree')
  })

  it('lays the stroke sheet beside its stacked figures in one lattice that divides', async () => {
    const { root, onRadicalClick } = await renderEntry(KANJI)
    const form = root.querySelector('.dict-form')
    const sheet = form.querySelector('.dict-form__sheet')
    const figures = [...form.querySelectorAll('.record')]
    expect(figures).toHaveLength(2)
    // The radical is its own glyph read き, not the Kangxi number it is
    // filed under: #75 is a fact about a dictionary's ordering (plan
    // 089). The number is still where the door leads.
    expect(figures.map(f => f.querySelector('.record__value').textContent)).toEqual(['4画', '木き'])
    expect(figures.map(f => f.querySelector('.record__label').textContent)).toEqual(['strokes', 'Radical'])
    const glyph = figures[1].querySelector('.record__value')
    expect(glyph.classList.contains('record__value--jp')).toBe(true)
    expect(getComputedStyle(glyph).fontFamily).toBe(probe('fontFamily', 'var(--font-jp)'))

    const s = sheet.getBoundingClientRect()
    const [a, b] = figures.map(f => f.getBoundingClientRect())
    // Sheet left, figures right, one under the other, the sheet as tall as both.
    expect(a.left).toBeGreaterThan(s.right - 1)
    expect(b.left).toBeCloseTo(a.left, 0)
    expect(b.top).toBeGreaterThan(a.bottom - 1)
    expect(s.top).toBeCloseTo(a.top, 0)
    expect(s.bottom).toBeCloseTo(b.bottom, 0)
    // Washi under the drawing, and a drawing in it.
    expect(getComputedStyle(sheet).backgroundColor).toBe(probe('backgroundColor', 'var(--paper)'))
    expect(sheet.querySelector('svg')).toBeTruthy()

    // The radical figure is a door.
    const door = form.querySelector('.record--door')
    expect(door.tagName).toBe('BUTTON')
    door.click()
    expect(onRadicalClick).toHaveBeenCalledWith(75)
  })

  // The sheet's KanjiVG file is a backend path like any other, so it has
  // to be resolved against the API origin (ADR 0008). It used to be
  // pasted onto a private `API_BASE = ''` this file kept of its own —
  // same-origin, unconditionally, written before the shell existed — so
  // in the WebView every kanji asked its own bundle for a stroke file
  // that isn't there and fell through to "not available", with the web
  // build none the wiser.
  it('fetches the stroke file from the API origin, never the WebView\'s own', async () => {
    await renderEntry(KANJI)
    const asked = globalThis.fetch.mock.calls
      .map(c => String(c[0]))
      .filter(u => u.includes('kanjivg'))
    expect(asked.length).toBeGreaterThan(0)
    expect(asked).toContain(`${SHELL_ORIGIN}/kanjivg/06728.svg`)
    expect(asked.every(u => u.startsWith(SHELL_ORIGIN))).toBe(true)
  })

  it('gives a kana the same lattice a kanji has: the sheet, its strokes, and its twin', async () => {
    // The sheet used to be the whole block — one full-width slab of the
    // brightest surface in the app, because a kana row carried no
    // second fact to print. It carries both now (plan 089).
    const { root, onKanaClick } = await renderEntry(KANA)
    const form = root.querySelector('.dict-form')
    const figures = [...form.querySelectorAll('.record')]
    expect(figures.map(f => f.querySelector('.record__value').textContent)).toEqual(['3画', 'ア'])
    expect(figures.map(f => f.querySelector('.record__label').textContent)).toEqual(['strokes', 'Katakana'])
    const sheet = form.querySelector('.dict-form__sheet')
    const s = sheet.getBoundingClientRect()
    const [a, b] = figures.map(f => f.getBoundingClientRect())
    expect(a.left).toBeGreaterThan(s.right - 1)
    expect(b.top).toBeGreaterThan(a.bottom - 1)
    expect(s.top).toBeCloseTo(a.top, 0)
    expect(s.bottom).toBeCloseTo(b.bottom, 0)
    // The twin is a door: あ opens ア.
    const door = form.querySelector('.record--door')
    expect(door.tagName).toBe('BUTTON')
    door.click()
    expect(onKanaClick).toHaveBeenCalledWith('ア', 'katakana')
  })

  it('leaves the sheet alone where a kana has no twin to pair it with', async () => {
    // えい is written エー, not えい + 0x60, so the pairing is not
    // one-to-one and the backend sends none. A lattice whose column
    // count its content cannot fill is what this avoids (DESIGN.md).
    const { root } = await renderEntry({ ...KANA, kana: 'えい', romaji: 'ei', twin: null, stroke_count: null, svg_url: null })
    expect(root.querySelector('.dict-form')).toBeNull()
  })

  // ── A character KANJIDIC2 has no gloss for ────────────────
  // Both halves of what 龒 used to show: a plate whose caption slot
  // printed nothing, over a lattice with a bare grey row under it.
  it("says so where KANJIDIC2 records no meaning, rather than printing an empty caption", async () => {
    const { root } = await renderEntry(POOL_KANJI)
    const caption = root.querySelector('.dict-plate__caption')
    expect(caption.textContent).toBe('No meaning recorded')
    // Book weight, not the 700 a real gloss is set in: the plate must not
    // put an absence in the same ink and weight as 木's TREE.
    expect(caption.classList.contains('dict-plate__caption--absent')).toBe(true)
    expect(getComputedStyle(caption).fontWeight).toBe('400')
    // And it is the caption alone — an empty meaning is no gloss list.
    expect(root.querySelector('.dict-gloss')).toBeNull()
  })

  it('lays the figures in one row where there is no sheet for them to stand beside', async () => {
    // The row count is the SHEET's measure. Counting rows without one
    // laid a 2x2 grid over two cells and left the second row bare
    // --surface-line: a grey band under the lattice on every character
    // KanjiVG has no diagram for.
    const { root } = await renderEntry(POOL_KANJI)
    const form = root.querySelector('.dict-form')
    expect(form.querySelector('.dict-form__sheet')).toBeNull()
    const figures = [...form.querySelectorAll('.record')]
    expect(figures.map(f => f.querySelector('.record__value').textContent)).toEqual(['21画', '竜りゅう'])
    const f = form.getBoundingClientRect()
    const [a, b] = figures.map(x => x.getBoundingClientRect())
    // Side by side, one row each side of the hairline...
    expect(b.left).toBeGreaterThan(a.right - 1)
    expect(a.top).toBeCloseTo(b.top, 0)
    // ...and the lattice ends where they end, to the hairline border.
    expect(f.bottom - Math.max(a.bottom, b.bottom)).toBeLessThan(2)
  })

  // ── A kana's own ledger (plan 088) ──────────────────────
  // The same block on the other half of the catalogue, and the one
  // difference that matters: a reader still learning the syllabary is
  // shown あさ rather than 朝, with the あ struck in the entry's ink
  // wherever in the word it falls.
  it('reads a kana into the words it is read in, and opens each of them', async () => {
    const kana = await renderEntry(KANA)
    const ledger = kana.root.querySelector('section[aria-label="Read in these words"]')
    const rows = [...ledger.querySelectorAll('.dict-word')]
    expect(rows.map(r => r.querySelector('.dict-word__jp').textContent))
      .toEqual(['あさ', 'あお', 'あそこ', 'ばあい'])
    expect(rows[0].querySelector('.dict-word__gloss').textContent).toBe('Morning')
    // The kana itself, picked out — first character or fourth.
    expect(rows.map(r => r.querySelector('.dict-word__hit').textContent)).toEqual(['あ', 'あ', 'あ', 'あ'])
    expect(rows[3].querySelector('.dict-word__jp').firstChild.textContent).toBe('ば')
    // A row is a door to the word's own entry; a word written in kana
    // alone (あそこ) is searched for by the reading, which is also its
    // headword.
    rows[0].click()
    expect(kana.onVocabClick).toHaveBeenCalledWith('朝', 'あさ')
    rows[2].click()
    expect(kana.onVocabClick).toHaveBeenCalledWith('あそこ', 'あそこ')
    // The drawing first, then the words -- the kanji panel's order,
    // since it is the same panel; the record is under the plate (plan 235).
    const order = [...kana.root.querySelectorAll('.dict-block')].map(b => b.getAttribute('aria-label'))
    expect(order).toEqual(['Stroke order', 'Read in these words'])
  })

  it('draws no ledger for a kana ordinary writing has no word for', async () => {
    const { root } = await renderEntry({ ...KANA, kana: 'ヲ', romaji: 'wo', type: 'katakana', vocab_examples: [] })
    expect(root.querySelector('.dict-words')).toBeNull()
    expect(root.textContent).not.toMatch(/Read in these words/)
  })

  it('opens a kanji\'s words from a ledger of doors, and a word\'s kanji from the same rows', async () => {
    const kanji = await renderEntry(KANJI)
    const rows = kanji.root.querySelectorAll('.dict-word')
    expect(rows).toHaveLength(4)
    expect(rows[0].querySelector('.dict-word__jp').textContent).toBe('木もく曜よう日び')
    expect(rows[0].querySelector('.dict-word__gloss').textContent).toBe('Thursday')
    expect(rows[1].querySelector('.dict-word__gloss').textContent).toBe('Lumber')
    rows[0].click()
    expect(kanji.onVocabClick).toHaveBeenCalledWith('木曜日', 'もくようび')
    // The sheet before the words (a 漢和辞典's order); the meaning is the
    // plate's and the record under it (plan 235).
    const order = [...kanji.root.querySelectorAll('.dict-block')].map(b => b.getAttribute('aria-label'))
    expect(order).toEqual(['Stroke order', 'Used in these words'])
    // Every gloss starts where the others do, beside its word.
    const glosses = [...rows].map(r => r.querySelector('.dict-word__gloss').getBoundingClientRect().left)
    for (const left of glosses) expect(left).toBeCloseTo(glosses[0], 0)
    expect(getComputedStyle(rows[0].querySelector('.dict-word__gloss')).textAlign).not.toBe('right')
    await kanji.screen.unmount()

    // The other direction of the same relationship, in the same row:
    // the character, the reading it takes in THIS word, and its own
    // gloss. It was a bare tile — a glyph in a box, saying nothing
    // (plan 089).
    const vocab = await renderEntry(VOCAB)
    expect(vocab.root.querySelector('.dict-parts')).toBeNull()
    const parts = [...vocab.root.querySelectorAll('.dict-word')]
    expect(parts.map(r => r.querySelector('.dict-word__jp').textContent)).toEqual(['食た'])
    expect(parts.map(r => r.querySelector('.dict-word__gloss').textContent)).toEqual(['Eat'])
    // The character is picked out in the entry's own ink, as the kanji
    // panel picks it out of every word it appears in.
    expect(parts[0].querySelector('.dict-word__hit').textContent).toBe('食た')
    parts[0].click()
    expect(vocab.onKanjiClick).toHaveBeenCalledWith('食')
  })

  // ── One entry, one card, wherever it was opened from ──
  // The three blocks below used to be gated on the handlers that make
  // them doors, so the sheet a run opens printed neither the radical
  // nor the words the kanji appears in — and losing the radical took
  // its cell out of the form lattice too. A caller that cannot
  // navigate now costs the card its doors, never its facts.
  it('prints every block for a caller that cannot navigate, as facts rather than doors', async () => {
    const { root } = await renderEntry(KANJI, { onClose: vi.fn() })   // no navigation offered
    const withDoors = await renderEntry(KANJI)
    const blocks = r => [...r.querySelectorAll('.dict-block')].map(b => b.getAttribute('aria-label'))
    expect(blocks(root)).toEqual(blocks(withDoors.root))
    // The same two figures beside the sheet, and the same word rows.
    expect(root.querySelectorAll('.dict-form .record')).toHaveLength(2)
    expect(root.querySelectorAll('.dict-word')).toHaveLength(4)
    // None of them is a control: nothing here pretends to be pressable.
    expect(root.querySelector('.record--door')).toBeNull()
    for (const row of root.querySelectorAll('.dict-word')) expect(row.tagName).toBe('DIV')
    await withDoors.screen.unmount()

    const vocab = await renderEntry(VOCAB, { onClose: vi.fn() })
    const parts = [...vocab.root.querySelectorAll('.dict-word')]
    expect(parts.map(r => r.querySelector('.dict-word__jp').textContent)).toEqual(['食た'])
    expect(parts[0].tagName).toBe('DIV')
  })

  it('prints the reader\'s record in one row under the plate, the due state in the schedule\'s own cell, and nothing for a card never reviewed', async () => {
    // At a desk dock's width; a phone sets the same cells two by two
    // (the shells' block, below).
    const { root, screen } = await renderEntry(KANJI, NAV(), { width: 460 })
    const record = root.querySelector('.dict-record')
    // Under the stripe, before the body, in every layout (plan 235): it
    // is about the reader, and it was the entry's foot.
    expect(record.previousElementSibling.classList.contains('dict-plate')).toBe(true)
    expect(record.getAttribute('aria-label')).toBe('Card stats')
    const cells = [...record.querySelectorAll('.record')]
    expect(cells).toHaveLength(4)
    // The fourth cell is the schedule's, so it is the one that says the
    // card is due -- in the due ink, in place of a date the reader would
    // otherwise have to compare against today (plan 089).
    expect(cells.map(c => c.querySelector('.record__value').textContent)).toEqual(['86%', '12/14', '7days', 'Now'])
    const due = cells[3].querySelector('.record__value')
    expect(due.classList.contains('record__value--due')).toBe(true)
    expect(getComputedStyle(due).color)
      .toBe(probe('color', 'color-mix(in srgb, var(--state-due) 65%, var(--text-primary))'))
    // Where the run can be boarded the cell is the door, and says so.
    expect(cells.map(c => c.querySelector('.record__label').textContent)).toEqual(['Accuracy', 'Reviews', 'Interval', 'Review'])
    // One row, four across, flush with the panel.
    const boxes = cells.map(el => el.getBoundingClientRect())
    for (let i = 1; i < boxes.length; i++) {
      expect(boxes[i].top).toBeCloseTo(boxes[0].top, 0)
      expect(boxes[i].left).toBeGreaterThan(boxes[i - 1].right - 1)
    }
    const panel = root.querySelector('.dict-entry').getBoundingClientRect()
    expect(boxes[0].left).toBeCloseTo(panel.left, 0)
    expect(boxes[3].right).toBeCloseTo(panel.right, 0)
    // The figures a rung down from the profile's: about the reader, not
    // the word, they were the largest type after the headword.
    expect(getComputedStyle(cells[0].querySelector('.record__value')).fontSize).toBe(probe('fontSize', 'var(--fs-lead)'))
    // The floating "DUE NOW" caption and the ghost across the foot are
    // both gone: the cell that owns the state is the thing to press.
    expect(root.querySelector('.dict-block__note')).toBeNull()
    expect(root.querySelector('.dict-due')).toBeNull()
    expect(cells[3].tagName).toBe('BUTTON')
    expect(cells[3].getAttribute('aria-label')).toBe('Review this card')
    // An edge of the due ink, never a fill.
    expect(getComputedStyle(cells[3]).backgroundColor).toBe(getComputedStyle(cells[0]).backgroundColor)
    await screen.unmount()

    const fresh = await renderEntry(VOCAB)
    expect(fresh.root.querySelector('.dict-record')).toBeNull()
    expect(fresh.root.querySelector('.records')).toBeNull()
  })

  it('boards the one card a due entry is, and only where a caller can offer the run', async () => {
    const { root, onReview, screen } = await renderEntry(KANJI)
    root.querySelector('.record--due').click()
    expect(onReview).toHaveBeenCalledWith('kanji_N5_木')
    await screen.unmount()

    // Over a run there is nothing to board, and an action with nowhere
    // to go is a dead control rather than a fact the way an inert row
    // is: the cell is the figure it always was.
    const sheet = await renderEntry(KANJI, { onClose: vi.fn() })
    expect(sheet.root.querySelector('.records')).toBeTruthy()
    expect(sheet.root.querySelector('.record--due')).toBeNull()
    const cells = [...sheet.root.querySelectorAll('.dict-record .record')]
    expect(cells[3].tagName).toBe('DIV')
    expect(cells[3].querySelector('.record__value--due').textContent).toBe('Now')
    expect(cells[3].querySelector('.record__label').textContent).toBe('Next review')
  })

  it('keeps the record of a card the level marked known, answered nowhere, its check on the schedule', async () => {
    // Plan 300: the level rule's card is mastered with no answer -- its
    // figures say so, and its check keeps its schedule and its door.
    const assumed = {
      ...KANJI,
      status: { ...KANJI.status, status: 'mastered', total_reviews: 0, correct_reviews: 0, accuracy: null, interval_days: 21 },
    }
    const { root, onReview, screen } = await renderEntry(assumed)
    const cells = [...root.querySelectorAll('.dict-record .record')]
    expect(cells.map(c => c.querySelector('.record__value').textContent)).toEqual(['—', '0/0', '21days', 'Now'])
    root.querySelector('.record--due').click()
    expect(onReview).toHaveBeenCalledWith('kanji_N5_木')
    await screen.unmount()
  })
})

// ── One action, on every kind of entry (plan 089) ──────────────
// The ＋ was a grammar point's alone, which made the same object three
// different cards depending on what was in it. What decides now is
// whether the server says there is an app card behind the entry —
// never the entry's type, and never a raw id, which a JMdict pool row
// carries without having a card.
describe('the ＋ — this entry into one of your decks', () => {
  const MINE = () => ({
    loaded: true,
    decksFor: kind => [{ id: 7, type: kind, name: 'deck' }],
    targetFor: kind => ({ id: 7, type: kind, name: 'deck' }),
    ensureDeck: vi.fn(), mineApp: vi.fn(async () => 1), mineCloze: vi.fn(),
    rememberTarget: vi.fn(), lastOutcome: null,
  })

  it.each([
    ['a kanji', KANJI, { source: 'kanji', level: 'N5', raw_id: 'kanji_N5_木' }],
    ['a word', VOCAB, { source: 'vocab', level: 'N5', raw_id: 'vocab_N5_食べる_たべる' }],
    ['a kana', KANA, { source: 'kana', level: 'hiragana_basic', raw_id: 'kana_あ' }],
  ])('adds %s to a deck of its own kind', async (_name, entry, card) => {
    const mining = MINE()
    const { root, screen } = await renderEntry(entry, { ...NAV(), mining })
    const actions = [...root.querySelectorAll('.dict-plate__actions .dict-plate__btn')]
    // The speaker, the ＋, the ✕ — one action row on every kind. The ＋
    // opens its menu (plan 093); with no shelf here, the deck row is
    // the whole of it.
    expect(actions.map(b => b.getAttribute('aria-label'))).toEqual(['Listen', 'Add', 'Close'])
    actions[1].click()
    await settle(30)
    const rows = [...document.querySelectorAll('.dict-add-menu__row')]
    expect(rows.map(r => r.textContent)).toEqual(['Add to a deck'])
    rows[0].click()
    await settle(60)
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    expect(mining.mineApp).toHaveBeenCalledWith({
      deckId: 7, source: card.source, level: card.level, rawId: card.raw_id, kind: card.source,
    })
    await screen.unmount()
  })

  it('adds a pool word to a vocab deck, with no level (plan 148)', async () => {
    const mining = MINE()
    const { root, screen } = await renderEntry(JMDICT, { ...NAV(), mining })
    const actions = [...root.querySelectorAll('.dict-plate__actions .dict-plate__btn')]
    expect(actions.map(b => b.getAttribute('aria-label'))).toEqual(['Listen', 'Add', 'Close'])
    actions[1].click()
    await settle(30)
    document.querySelector('.dict-add-menu__row').click()
    await settle(60)
    expect(mining.mineApp).toHaveBeenCalledWith({
      deckId: 7, source: 'vocab', level: null, rawId: 'vocab_jmdict_4242', kind: 'vocab',
    })
    await screen.unmount()
  })

  it('never offers to review a pool word, which the queue asks only through a deck', async () => {
    const due = { ...JMDICT, status: { ...JMDICT.status, status: 'learning', total_reviews: 3, correct_reviews: 3, due: true } }
    const { root, screen } = await renderEntry(due)
    expect(root.querySelector('.records')).toBeTruthy()
    expect(root.querySelector('.dict-due')).toBeNull()
    await screen.unmount()
  })

  it('offers nothing where the screen has no decks to write to', async () => {
    const { root } = await renderEntry(KANJI)   // no mining
    const actions = [...root.querySelectorAll('.dict-plate__actions .dict-plate__btn')]
    expect(actions.map(b => b.getAttribute('aria-label'))).toEqual(['Listen', 'Close'])
  })
})

// ── The ★ — this entry on your shelf (plan 093) ─────────────
describe('the shelf row — this entry on your shelf', () => {
  // A shelf as useFavorites holds one, in miniature: the state, and a
  // toggle that flips it or refuses.
  const SHELF = (kept = false, refuse = null) => {
    const shelf = {
      loaded: true, count: kept ? 1 : 0,
      has: () => shelf.kept,
      toggle: vi.fn(async () => {
        if (refuse) throw refuse
        shelf.kept = !shelf.kept
        return shelf.kept
      }),
      kept,
    }
    return shelf
  }
  const plus = root => root.querySelector('.dict-plate__add-btn')
  // The menu is portaled out of the plate (AddMenu), so it is found in
  // the document rather than under the entry.
  const rows = () => [...document.querySelectorAll('.dict-add-menu__row')]

  it('prints no ＋ where there is neither a shelf nor a deck to add to', async () => {
    const { root } = await renderEntry(JMDICT)
    expect(root.querySelector('.dict-plate__add-btn')).toBeNull()
  })

  it('offers the shelf alone where the entry has no card to add', async () => {
    const { root } = await renderEntry(POOL_KANJI, { ...NAV(), favorites: SHELF(false), mining: { targetFor: () => null, decksFor: () => [], ensureDeck: vi.fn(), mineApp: vi.fn() } })
    plus(root).click()
    await settle(30)
    expect(rows(root).map(r => r.textContent)).toEqual(['Keep in favourites'])
  })

  it('offers both rows for a pool word, which a vocab deck takes (plan 148)', async () => {
    const { root } = await renderEntry(JMDICT, { ...NAV(), favorites: SHELF(false), mining: { targetFor: () => null, decksFor: () => [], ensureDeck: vi.fn(), mineApp: vi.fn() } })
    plus(root).click()
    await settle(30)
    expect(rows(root).map(r => r.textContent)).toEqual(['Keep in favourites', 'Add to a deck'])
  })

  it('opens both rows under the ＋, keeps from the shelf row, and lights the ring once kept', async () => {
    const shelf = SHELF(false)
    const mining = { targetFor: () => ({ id: 7 }), decksFor: () => [], ensureDeck: vi.fn(), mineApp: vi.fn(async () => 1) }
    const { root } = await renderEntry(KANJI, { ...NAV(), favorites: shelf, mining })
    const actions = [...root.querySelectorAll('.dict-plate__actions .dict-plate__btn')]
    expect(actions.map(b => b.getAttribute('aria-label'))).toEqual(['Listen', 'Add', 'Close'])
    expect(plus(root).getAttribute('aria-expanded')).toBe('false')
    // Resolved inside the dock, where the shell injects the pigment.
    const ring = probe('borderColor', 'var(--line-color)', root.querySelector('.dict-dock'))
    expect(getComputedStyle(plus(root)).borderColor).not.toBe(ring)

    plus(root).click()
    await settle(30)
    expect(plus(root).getAttribute('aria-expanded')).toBe('true')
    expect(rows(root).map(r => r.textContent)).toEqual(['Keep in favourites', 'Add to a deck'])
    expect(rows(root)[0].getAttribute('aria-checked')).toBe('false')
    expect(rows(root)[0].querySelector('polygon').getAttribute('fill')).toBe('none')

    rows(root)[0].click()
    await settle(60)
    expect(shelf.toggle).toHaveBeenCalledWith(KANJI)
    // The choice closes the menu; the ＋ wears the ring for a kept entry.
    // A choice hands the focus back to the ＋ (AddMenu), and its focus
    // ring is the same pigment: read the kept ring with the focus away.
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    plus(root).blur()
    expect(getComputedStyle(plus(root)).borderColor).toBe(ring)
    expect(root.querySelector('.dict-plate__actions .analysis-mine-status')).toBeNull()

    // Reopened, the row reads the other way and the star is filled in
    // the row's own ink — no line pigment on the learner's mark.
    plus(root).click()
    await settle(30)
    expect(rows(root)[0].textContent).toBe('Remove from favourites')
    expect(rows(root)[0].getAttribute('aria-checked')).toBe('true')
    expect(rows(root)[0].querySelector('polygon').getAttribute('fill')).toBe('currentColor')
    expect(getComputedStyle(rows(root)[0]).color).toBe(getComputedStyle(plus(root)).color)

    // The deck row is the analyzer's press: the remembered deck, then
    // the outcome beside the ＋.
    rows(root)[1].click()
    await settle(60)
    expect(mining.mineApp).toHaveBeenCalledWith({ deckId: 7, source: 'kanji', level: 'N5', rawId: 'kanji_N5_木', kind: 'kanji' })
    expect(root.querySelector('.dict-plate__actions .analysis-mine-status').textContent).toBe('In deck')
  })

  it('closes on Escape and on a press outside, without choosing', async () => {
    const shelf = SHELF(false)
    const { root } = await renderEntry(KANJI, { ...NAV(), favorites: shelf })
    plus(root).click()
    await settle(30)
    expect(document.querySelector('.dict-add-menu')).not.toBeNull()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    await settle(30)
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    plus(root).click()
    await settle(30)
    root.querySelector('.dict-plate__word').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle(30)
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    expect(shelf.toggle).not.toHaveBeenCalled()
  })

  it('says so beside the ＋ when the write does not take, and stays out', async () => {
    const full = Object.assign(new Error('favorites_full'), { status: 409 })
    const { root } = await renderEntry(KANJI, { ...NAV(), favorites: SHELF(false, full) })
    plus(root).click()
    await settle(30)
    rows(root)[0].click()
    await settle(60)
    // The focus handed back to the ＋ rings it in the same pigment.
    plus(root).blur()
    expect(getComputedStyle(plus(root)).borderColor).not.toBe(probe('borderColor', 'var(--line-color)', root.querySelector('.dict-dock')))
    expect(root.querySelector('.dict-plate__actions .analysis-mine-status').textContent)
      .toBe('Favourites are full — remove one first.')
  })

  // Portaled out of the plate (AddMenu), the menu is out of its Tab
  // order, so it takes the keyboard itself.
  it('takes the keyboard as a menu: the first row focused, ↑/↓ between rows, Escape and Tab back to the ＋', async () => {
    const shelf = SHELF(false)
    // No deck remembered: the deck row opens the picker.
    const mining = { targetFor: () => null, decksFor: () => [], ensureDeck: vi.fn(), mineApp: vi.fn(async () => 1) }
    const { root } = await renderEntry(KANJI, { ...NAV(), favorites: shelf, mining })
    plus(root).focus()
    await userEvent.keyboard('{Enter}')
    await settle(30)
    expect(document.activeElement).toBe(rows()[0])
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(rows()[1])
    await userEvent.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(rows()[0])
    await userEvent.keyboard('{ArrowUp}')
    expect(document.activeElement).toBe(rows()[1])
    await userEvent.keyboard('{Home}')
    expect(document.activeElement).toBe(rows()[0])
    await userEvent.keyboard('{Escape}')
    await settle(30)
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    expect(document.activeElement).toBe(plus(root))

    await userEvent.keyboard('{Enter}')
    await settle(30)
    expect(document.activeElement).toBe(rows()[0])
    await userEvent.keyboard('{Tab}')
    await settle(30)
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    expect(document.activeElement).toBe(plus(root))

    // A choice hands the focus back to the ＋ before it acts, so the
    // deck picker it opens gives it back there on closing.
    await userEvent.keyboard('{Enter}')
    await settle(30)
    await userEvent.keyboard('{End}{Enter}')
    await settle(60)
    expect(document.querySelector('.dict-add-menu')).toBeNull()
    expect(document.querySelector('[role="dialog"] .picker')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    await settle(60)
    expect(document.querySelector('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(plus(root))
    expect(shelf.toggle).not.toHaveBeenCalled()
  })
})

// ── One definition, however many rows JMdict files it under ────
describe('the senses — folded where they say the same thing', () => {
  const TWICE = {
    ...VOCAB,
    senses: [
      { number: 1, glossary: 'every month, each month, monthly', tags: [{ code: 'adv', label: 'adv' }, { code: 'common', label: 'common' }] },
      { number: 2, glossary: 'every month, each month, monthly', tags: [{ code: 'adv', label: 'adv' }, { code: 'top3k', label: 'top 3k' }] },
    ],
    examples: [
      { jp: '毎月手紙を書きます。', en: 'I write a letter every month.', sense_number: 2,
        segments: [{ text: '毎月', reading: 'まいげつ', highlight: true }, { text: '手紙', reading: 'てがみ' }, { text: 'を' }, { text: '書', reading: 'か' }, { text: 'きます。' }] },
    ],
  }

  it('prints one numbered sense with both rows\' tags, and the sentences of each', async () => {
    const { root } = await renderEntry(TWICE)
    const senses = [...root.querySelectorAll('.dict-sense')]
    expect(senses).toHaveLength(1)
    expect(senses[0].querySelector('.dict-sense__gloss').textContent)
      .toBe('Every month·each month·monthly')
    expect([...senses[0].querySelectorAll('.dict-tag')].map(el => el.textContent))
      .toEqual(['adv', 'common', 'top 3k'])
    // The sentence was nested under the sense that was folded away; it
    // has to arrive under the one that survived, not fall out as a
    // loose example under its own block.
    expect(senses[0].querySelectorAll('.dict-ex')).toHaveLength(1)
    const labels = [...root.querySelectorAll('.dict-block')].map(b => b.getAttribute('aria-label'))
    expect(labels.filter(l => l === 'Examples')).toHaveLength(0)
  })
})

describe('the readings — two on the plate, all of them in a sheet of their own', () => {
  // The sheet is the phone chrome's, and a tablet's: on the desk the
  // readings open in the entry's own place instead (plan 120;
  // dictionary.desktop's own case). So these run just under the desk's
  // line, and hand the file's width back after.
  beforeEach(async () => { await page.viewport(1099, 900) })
  afterEach(async () => { await page.viewport(1300, 900) })
  const sheet = () => document.querySelector('.dict-sheet__scrim--over .dict-sheet[role="dialog"]')
  // A real Escape targets the focused control, which useDialog has
  // placed inside the top sheet; dispatched there, it climbs through
  // window's capture phase first.
  const escape = () => (document.activeElement ?? document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  )

  it('opens every reading with its words in a sheet over the entry, and leaves the entry as it is', async () => {
    const { root, onVocabClick } = await renderEntry(KANJI)
    const ledger = () => root.querySelector('section[aria-label="Used in these words"]')
    expect(ledger()).toBeTruthy()
    expect(sheet()).toBeNull()

    const door = root.querySelector('.dict-plate__more')
    expect(door.getAttribute('aria-haspopup')).toBe('dialog')
    door.click()
    await settle()
    expect(door.getAttribute('aria-expanded')).toBe('true')
    const dialog = sheet()
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.getAttribute('aria-label')).toBe('All readings: 木')
    // Nothing of it is on the entry itself.
    expect(root.querySelector('.dict-readings')).toBeNull()
    expect(ledger()).toBeTruthy()
    // Its head is the plate's construction without the registers.
    expect(dialog.querySelector('.dict-readings__glyph').textContent).toBe('木')
    expect(dialog.querySelector('.dict-readings__title').textContent).toBe('All readings')
    expect(dialog.querySelector('.dict-plate__stripe')).toBeTruthy()
    expect(dialog.querySelector('.dict-plate__word')).toBeNull()

    // Two gates, one per register, each naming itself in full — the
    // name with the count of readings behind it. It led with 音読み
    // and captioned it until 2026-09-21, when the ornamental Japanese
    // half of a label went app-wide; the name carries the gate now.
    // The deck's order starts with an on reading, so that is the gate
    // standing open.
    const gates = [...dialog.querySelectorAll('.dict-gate')]
    expect(gates.map(g => g.querySelector('.dict-gate__jp'))).toEqual([null, null])
    expect(gates.map(g => g.querySelector('.dict-gate__name').textContent))
      .toEqual(['Chinese reading2', 'Japanese reading2'])
    expect(gates.map(g => g.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    expect(dialog.querySelector('.dict-readings').getAttribute('aria-label')).toBe('Chinese reading')

    // Only the open register is on screen, and inside it only the
    // readings the deck has words for stand as bands…
    const bands = () => [...dialog.querySelectorAll('.dict-rd')]
    const glosses = () => [...dialog.querySelectorAll('.dict-word__gloss')].map(el => el.textContent)
    const pills = () => [...dialog.querySelectorAll('.dict-rest__chip')].map(el => el.textContent)
    expect(bands().map(b => b.querySelector('.dict-rd__yomi').textContent)).toEqual(['モク'])
    expect(bands().map(b => b.querySelector('.dict-rd__kind').textContent)).toEqual(['音'])
    expect(glosses()).toEqual(['Thursday', 'Lumber'])
    // …and the readings no word demonstrates close the list as pills,
    // under a caption that finally says what they are.
    expect(pills()).toEqual(['ボク'])
    expect(dialog.querySelector('.dict-rest__cap').textContent).toBe('No example words yet')
    expect(dialog.querySelector('.dict-rest').getAttribute('aria-label')).toBe('No example words yet')
    // Pills come after the bands.
    expect(bands()[0].compareDocumentPosition(dialog.querySelector('.dict-rest')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    // Each row picks out the kanji it is an example of — by contrast
    // here, not by colour: the kanji and its reading in the ambient ink,
    // the rest of the word in the secondary one. The reading over the
    // rows is the list's gold, and five gold kanji under it made the
    // sheet one colour.
    for (const row of dialog.querySelectorAll('.dict-word')) {
      expect(baseText(row.querySelector('.dict-word__hit'))).toBe('木')
    }
    const hit = dialog.querySelector('.dict-word__hit')
    const rt = hit.querySelector('rt')
    const primary = probe('color', 'var(--text-primary)', root)
    expect(getComputedStyle(hit).color).toBe(primary)
    expect(getComputedStyle(rt).color).toBe(primary)
    expect(getComputedStyle(hit.closest('.dict-word__jp')).color).toBe(probe('color', 'var(--text-secondary)', root))
    const ink = probe('color', 'color-mix(in srgb, var(--line-jisho) 60%, var(--text-primary))', root)
    expect(getComputedStyle(dialog.querySelector('.dict-rd__yomi')).color).toBe(ink)
    // …and the declaration that keeps a reading wider than its kanji
    // from hanging off the side of it. Asserted here as the computed
    // value, which no font can move; the geometry it buys is measured
    // in its own test below, on a reading long enough to be the wider
    // of the two however the kana are set.
    expect(getComputedStyle(hit).rubyAlign).toBe('space-between')
    // The ledger underneath keeps the entry's ink: the sheet's rows
    // stand under a gold reading, the ledger's under nothing.
    const led = root.querySelector('section[aria-label="Used in these words"] .dict-word__hit')
    expect(getComputedStyle(led).color).toBe(ink)

    // The other gate swaps the list for the other register's, mark and
    // all — the two are never on screen together to be confused.
    gates[1].click()
    await settle()
    expect(gates.map(g => g.getAttribute('aria-pressed'))).toEqual(['false', 'true'])
    expect(bands().map(b => b.querySelector('.dict-rd__yomi').textContent)).toEqual(['き'])
    expect(bands().map(b => b.querySelector('.dict-rd__kind').textContent)).toEqual(['訓'])
    expect(glosses()).toEqual(['Tree', 'Garden shrubs'])
    expect(pills()).toEqual(['こ~'])
    gates[0].click()
    await settle()

    // A word that jumps closes the sheet: its entry is leaving.
    dialog.querySelector('.dict-word').click()
    await settle()
    expect(onVocabClick).toHaveBeenCalledWith('木曜日', 'もくようび')
    expect(sheet()).toBeNull()
    expect(door.getAttribute('aria-expanded')).toBe('false')
  })

  it('closes from its ✕, its scrim and Escape — and Escape reaches nothing beneath it', async () => {
    const { root, onClose } = await renderEntry(KANJI)
    const door = root.querySelector('.dict-plate__more')
    // Stands in for the dictionary screen's own window-level Escape,
    // which closes the dock.
    const beneath = vi.fn()
    window.addEventListener('keydown', beneath)
    try {
      // A pointer or the keyboard focuses the door before it opens; a
      // programmatic click alone does not, and there would be no opener
      // to hand focus back to.
      door.focus(); door.click(); await settle()
      expect(sheet().contains(document.activeElement)).toBe(true)
      escape(); await settle()
      expect(sheet()).toBeNull()
      expect(beneath).not.toHaveBeenCalled()
      expect(onClose).not.toHaveBeenCalled()
      // Focus comes back to the door that opened it.
      expect(document.activeElement).toBe(door)

      door.click(); await settle()
      sheet().querySelector('.dict-plate__btn').click(); await settle()
      expect(sheet()).toBeNull()

      door.click(); await settle()
      document.querySelector('.dict-sheet__scrim--over').click(); await settle()
      expect(sheet()).toBeNull()
    } finally {
      window.removeEventListener('keydown', beneath)
    }
  })

  it('stacks over the lookup sheet, and Escape peels one sheet at a time', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [KANJI] }) })
    const onClose = vi.fn()
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet term="木" category="kanji" session={{ access_token: 'tok' }} onClose={onClose} />
      </LangProvider>
    )
    await settle(120)
    const lookup = document.querySelector('.dict-sheet__scrim:not(.dict-sheet__scrim--over) .dict-sheet[role="dialog"]')
    lookup.querySelector('.dict-plate__more').click()
    await settle()
    expect(sheet()).toBeTruthy()
    // Above the lookup sheet, not beside it.
    expect(Number(getComputedStyle(document.querySelector('.dict-sheet__scrim--over')).zIndex))
      .toBeGreaterThan(Number(getComputedStyle(lookup.parentElement).zIndex))
    // The lookup sheet can open an entry of its own now, so the words
    // in here are doors too — and taking one closes this sheet, since
    // the entry it was listing the readings of is no longer the one
    // underneath (the same rule as "closes when the entry changes").
    for (const r of sheet().querySelectorAll('.dict-word')) {
      expect(r.tagName).toBe('BUTTON')
      expect(r.querySelector('.dict-word__chev')).toBeTruthy()
    }
    escape(); await settle()
    expect(sheet()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    expect(document.body.contains(lookup)).toBe(true)
    escape(); await settle()
    expect(onClose).toHaveBeenCalledTimes(1)
    await screen.unmount()
  })

  it('keeps the door for a kanji whose two readings all fit, without a count', async () => {
    const { root } = await renderEntry({ ...KANJI, kana: 'サン・やま', readings: [{ reading: 'サン', words: [] }, { reading: 'やま', words: [KANJI.vocab_examples[0]] }] })
    expect([...root.querySelectorAll('.dict-plate__yomi')].map(el => el.textContent.replace(/^[音訓]/, ''))).toEqual(['サン', 'やま'])
    const door = root.querySelector('.dict-plate__more')
    expect(door.textContent).toBe('')
    expect(door.querySelector('svg')).toBeTruthy()
  })

  it('offers no door when the entry carries no grouping', async () => {
    const { root } = await renderEntry({ ...KANJI, readings: undefined })
    expect(root.querySelectorAll('.dict-plate__yomi')).toHaveLength(2)
    expect(root.querySelector('.dict-plate__more')).toBeNull()
  })

  it('picks the kanji out of every ledger row, in the entry ink', async () => {
    const { root } = await renderEntry(KANJI)
    const rows = [...root.querySelectorAll('section[aria-label="Used in these words"] .dict-word')]
    expect(rows).toHaveLength(4)
    const ink = probe('color', 'color-mix(in srgb, var(--line-jisho) 60%, var(--text-primary))')
    for (const row of rows) {
      const hit = row.querySelector('.dict-word__hit')
      expect(baseText(hit)).toBe('木')
      expect(getComputedStyle(hit).color).toBe(ink)
      expect(getComputedStyle(hit.querySelector('rt')).color).toBe(ink)
    }
    // The rest of the word keeps the ambient ink.
    const plain = rows[0].querySelector('.dict-word__jp ruby:not(.dict-word__hit)')
    expect(getComputedStyle(plain).color).toBe(probe('color', 'var(--text-primary)', root))
    // A word read by one of the character's readings needs no mark.
    expect(root.querySelector('section[aria-label="Used in these words"] .dict-kind')).toBeNull()
  })

  // 今朝 is けさ, and け is no reading of 今: study/furigana.py keeps one
  // ruby over the pair (熟字訓), so 今 has no part of its own to carry
  // the hit. It used to go unmarked, the one row in the ledger with no
  // gold in it.
  it('picks the kanji out of a word read as a whole, and marks the row 熟', async () => {
    const { root } = await renderEntry({
      ...KANJI, kanji: '今', kana: 'コン・キン・いま',
      vocab_examples: [
        { kanji: '今週', kana: 'こんしゅう', meaning: 'this week', level: 'N5',
          furigana: [{ text: '今', reading: 'こん' }, { text: '週', reading: 'しゅう' }] },
        { kanji: '今朝', kana: 'けさ', meaning: 'this morning', level: 'N5',
          furigana: [{ text: '今朝', reading: 'けさ' }] },
      ],
      readings: [],
    })
    const [split, whole] = root.querySelectorAll('section[aria-label="Used in these words"] .dict-word')
    const ink = probe('color', 'color-mix(in srgb, var(--line-jisho) 60%, var(--text-primary))')

    const hit = whole.querySelector('.dict-word__hit')
    expect(hit.textContent).toBe('今')
    expect(getComputedStyle(hit).color).toBe(ink)
    // The reading is the word's, not 今's: it keeps the row's own ink.
    const rt = whole.querySelector('rt')
    expect(rt.textContent).toBe('けさ')
    expect(getComputedStyle(rt).color).not.toBe(ink)
    expect(baseText(whole.querySelector('.dict-word__jp'))).toBe('今朝')

    const mark = whole.querySelector('.dict-kind')
    expect(mark.querySelector('[aria-hidden="true"]').textContent).toBe('熟')
    expect(mark.querySelector('.sr-only').textContent).toBe('Read as a whole word')
    expect(split.querySelector('.dict-kind')).toBeNull()
  })

  // The wide-reading case, on its own fixture and away from the big
  // test, because proving it needs a reading that is the wider of the
  // two in ANY font. There is no Japanese webfont in the test browser
  // — the lane loads index.css, not the @fontsource faces main.jsx
  // pulls in — and the runner's fallback sets kana at roughly 0.6em
  // against the runner-independent 1em of a CJK glyph. An earlier form
  // of this assertion used 木 over もく, two kana, and read 20px on a
  // machine with Noto installed and 11.89px on CI. Five kana clears an
  // em with room to spare either way.
  it('centres a kanji under a reading wider than it is', async () => {
    const { root } = await renderEntry({
      ...KANJI, kanji: '承', kana: 'ショウ・うけたまわ.る',
      vocab_examples: [],
      readings: [{ reading: 'うけたまわ.る', words: [{
        kanji: '承る', kana: 'うけたまわる', meaning: 'to hear, to be told',
        furigana: [{ text: '承', reading: 'うけたまわ' }, { text: 'る' }],
      }] }],
    })
    root.querySelector('.dict-plate__more').click()
    await settle()
    const hit = sheet().querySelector('.dict-word__hit')
    const hitBox = hit.getBoundingClientRect()
    const rtBox = hit.querySelector('rt').getBoundingClientRect()
    // The case in question: the reading really is the wider of the two.
    // Measured against the same glyph set the same way and NOT against
    // the font size — "a CJK glyph advances one em" is true of a real
    // Japanese face and false of the fallback a runner without one
    // reaches for, which is precisely how the earlier assertion passed
    // here and failed on CI.
    const ruler = document.createElement('span')
    ruler.className = 'dict-word__jp'
    ruler.lang = 'ja'
    ruler.textContent = '承'
    hit.closest('.dict-word__head').appendChild(ruler)
    const glyph = ruler.getBoundingClientRect().width
    ruler.remove()
    expect(rtBox.width).toBeGreaterThan(glyph)
    // The base's box grew to hold it — that widening IS the fix — so
    // the reading no longer overhangs the text beside its kanji.
    expect(hitBox.width).toBeGreaterThanOrEqual(rtBox.width - 0.5)
    expect(rtBox.left).toBeGreaterThanOrEqual(hitBox.left - 0.5)
    expect(rtBox.right).toBeLessThanOrEqual(hitBox.right + 0.5)
  })

  it('offers no gates for one register, and no pill row when every reading has words', async () => {
    const { root } = await renderEntry({
      ...KANJI, kana: 'やま', readings: [{ reading: 'やま', words: [KANJI.vocab_examples[2]] }],
    })
    root.querySelector('.dict-plate__more').click()
    await settle()
    // A segmented control with one segment is a label pretending to be
    // a choice: the one register is simply the list.
    expect(sheet().querySelector('.dict-gates')).toBeNull()
    expect([...sheet().querySelectorAll('.dict-rd__yomi')].map(el => el.textContent)).toEqual(['やま'])
    expect(sheet().querySelector('.dict-rd__kind').textContent).toBe('訓')
    expect(sheet().querySelector('.dict-rest')).toBeNull()
  })

  it('closes when the entry changes under it', async () => {
    const handlers = NAV()
    const screen = await render(
      <LangProvider>
        <aside className="dict-dock" style={{ width: 400 }}>
          <DictionaryDetail entry={KANJI} {...handlers} />
        </aside>
      </LangProvider>
    )
    await settle()
    screen.container.querySelector('.dict-plate__more').click()
    await settle()
    expect(sheet()).toBeTruthy()
    await screen.rerender(
      <LangProvider>
        <aside className="dict-dock" style={{ width: 400 }}>
          <DictionaryDetail entry={{ ...KANJI, kanji: '生', kana: 'セイ・ショウ・い.きる・なま', readings: [{ reading: 'セイ', words: [] }] }} {...handlers} />
        </aside>
      </LangProvider>
    )
    await settle()
    expect(sheet()).toBeNull()
    expect(screen.container.querySelector('.dict-plate__more').getAttribute('aria-expanded')).toBe('false')
  })

  it('is the whole screen on a phone, the list scrolling under a fixed head and sticky bands', async () => {
    await page.viewport(390, 700)
    const { root } = await renderEntry(KANJI, NAV(), { width: null })
    root.querySelector('.dict-plate__more').click()
    await settle()
    const dialog = sheet()
    const r = dialog.getBoundingClientRect()
    expect(Math.round(r.width)).toBe(vw())
    expect(Math.round(r.height)).toBe(vh())
    // This sheet alone scrolls its body rather than itself: the bands
    // stick to the top of the LIST, which they can only do if no
    // sticky plate is stacked above them in the same scroller.
    const body = dialog.querySelector('.dict-entry__body')
    expect(getComputedStyle(dialog).overflow).toBe('hidden')
    expect(getComputedStyle(body).overflowY).toBe('auto')
    expect(getComputedStyle(dialog.querySelector('.dict-rd__head')).position).toBe('sticky')
    // The head sits above the scroller and so cannot scroll away, and
    // the gates ride with it.
    expect(body.contains(dialog.querySelector('.dict-plate'))).toBe(false)
    expect(body.contains(dialog.querySelector('.dict-gates'))).toBe(false)
    expect(getComputedStyle(dialog.querySelector('.dict-entry__close')).display).not.toBe('none')
  })
})

describe('the shells — one panel, a column, a modal, the whole screen', () => {
  it('wears 辞書\'s pigment from its shell, as a stripe and never a fill', async () => {
    const { root } = await renderEntry(KANJI)
    const stripe = root.querySelector('.dict-plate__stripe')
    expect(getComputedStyle(stripe).backgroundColor).toBe(probe('backgroundColor', 'var(--line-jisho)'))
    expect(getComputedStyle(stripe).height).toBe('3px')
    // Plate and body are the one card surface.
    const plate = root.querySelector('.dict-plate')
    expect(getComputedStyle(plate).backgroundColor).toBe(probe('backgroundColor', 'var(--surface)', root))
  })

  it('is a sticky column on a desktop, with no close slab', async () => {
    const { root } = await renderEntry(KANJI)
    const dock = root.querySelector('.dict-dock')
    expect(getComputedStyle(dock).position).toBe('sticky')
    expect(getComputedStyle(root.querySelector('.dict-entry__close')).display).toBe('none')
  })

  it('is a centred modal between the phone and the desktop', async () => {
    await page.viewport(900, 800)
    const { root } = await renderEntry(KANJI, NAV(), { width: null })
    const dock = root.querySelector('.dict-dock')
    expect(getComputedStyle(dock).position).toBe('fixed')
    const r = dock.getBoundingClientRect()
    expect(Math.round(r.width)).toBe(640)
    expect(Math.round(r.left + r.width / 2)).toBe(Math.round(vw() / 2))
    expect(getComputedStyle(root.querySelector('.dict-entry__close')).display).toBe('none')
  })

  it('is the whole screen on a phone, the plate staying put while the body scrolls, the close slab at the foot', async () => {
    await page.viewport(390, 700)
    const { root } = await renderEntry(KANJI, NAV(), { width: null })
    const dock = root.querySelector('.dict-dock')
    const r = dock.getBoundingClientRect()
    expect(getComputedStyle(dock).position).toBe('fixed')
    expect(Math.round(r.width)).toBe(vw())
    expect(Math.round(r.height)).toBe(vh())
    expect(getComputedStyle(dock).borderRadius).toBe('0px')

    const plate = root.querySelector('.dict-plate')
    expect(getComputedStyle(plate).position).toBe('sticky')
    expect(dock.scrollHeight).toBeGreaterThan(dock.clientHeight)
    dock.scrollTop = 250
    await settle()
    expect(plate.getBoundingClientRect().top).toBeCloseTo(r.top, 0)
    // The word is still readable over the scrolled body.
    expect(getComputedStyle(plate).backgroundColor).not.toBe('rgba(0, 0, 0, 0)')

    const close = root.querySelector('.dict-entry__close')
    expect(getComputedStyle(close).display).not.toBe('none')
    dock.scrollTop = dock.scrollHeight
    await settle()
    expect(close.getBoundingClientRect().bottom).toBeLessThanOrEqual(r.bottom + 1)
  })

  it('keeps the lattices whole at phone width', async () => {
    // The record measures itself (plan 235): two by two on any phone,
    // one row of four from a desk dock's width, every label whole either
    // way -- in French, whose INTERVALLE is the longest, and in whatever
    // face the runner falls back to.
    localStorage.setItem('lang', 'fr')
    for (const [viewport, width, rows] of [[430, null, 2], [412, null, 2], [360, null, 2], [1300, 460, 1]]) {
      await page.viewport(viewport, 844)
      const { screen, root } = await renderEntry(KANJI, NAV(), { width })
      const boxes = [...root.querySelectorAll('.dict-record .record')].map(el => el.getBoundingClientRect())
      expect(new Set(boxes.map(box => Math.round(box.top))).size, `${width ?? viewport}px`).toBe(rows)
      for (const box of boxes) expect(box.right).toBeLessThanOrEqual(vw() + 0.5)
      for (const label of root.querySelectorAll('.dict-record .record__label')) {
        expect(label.scrollWidth, `${label.textContent} at ${width ?? viewport}px`).toBeLessThanOrEqual(label.clientWidth)
      }
      await screen.unmount()
    }
    localStorage.setItem('lang', 'en')
    await page.viewport(390, 844)
    const { root } = await renderEntry(KANJI, NAV(), { width: null })
    const form = root.querySelector('.dict-form')
    const sheet = form.querySelector('.dict-form__sheet').getBoundingClientRect()
    const figs = [...form.querySelectorAll('.record')].map(f => f.getBoundingClientRect())
    expect(figs[0].left).toBeGreaterThan(sheet.right - 1)
    expect(figs[1].top).toBeGreaterThan(figs[0].bottom - 1)
  })
})

describe('the lookup sheet — the same panel, over a quiz', () => {
  it('fetches the term, opens as a dialog in the dictionary\'s pigment, and closes on Escape', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [KANJI] }) })
    const onClose = vi.fn()
    const screen = await render(
      <LangProvider>
        <button type="button" id="opener">open</button>
        <DictionaryLookupSheet term="木" category="kanji" session={{ access_token: 'tok' }} onClose={onClose} />
      </LangProvider>
    )
    await settle(120)
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')
    expect(dialog).toBeTruthy()
    expect(dialog.getAttribute('aria-modal')).toBe('true')
    expect(dialog.querySelector('.dict-plate__word').textContent).toBe('木')
    // The shell injects the pigment here too — this portal sits under
    // <body>, outside any station header.
    const stripe = dialog.querySelector('.dict-plate__stripe')
    expect(getComputedStyle(stripe).backgroundColor).toBe(probe('backgroundColor', 'var(--line-jisho)'))
    // The entry is whole here — the same blocks the catalogue prints —
    // and the doors that have somewhere to go open INTO the sheet. The
    // radical's has nowhere to go unless the caller offers it one (it
    // opens the catalogue's index, and this one is over a quiz), so it
    // prints as the figure it is. The case below is the other half.
    expect(dialog.querySelectorAll('.dict-word')).toHaveLength(4)
    expect(dialog.querySelector('.dict-word').tagName).toBe('BUTTON')
    expect(dialog.querySelectorAll('.dict-form .record')).toHaveLength(2)
    expect(dialog.querySelector('.record--door')).toBeNull()
    // Nothing to go back to yet: one entry on the stack.
    expect(dialog.querySelector('.dict-plate__back')).toBeNull()
    // The ✕ is present on a desktop, where a modal has no slab.
    expect(getComputedStyle(dialog.querySelector('.dict-entry__close')).display).toBe('none')
    expect(dialog.querySelectorAll('.dict-plate__btn')).toHaveLength(2)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
    await screen.unmount()
  })

  // ── The doors open into the sheet ──
  // A reader who taps 木曜日 under 木 mid-review is asking what a reader
  // in the catalogue asks by tapping the same row. The catalogue
  // answers by moving itself; this has nothing to move, so the entries
  // stack inside it and ‹ walks back out.
  it('opens a word row into itself, and walks back out of it', async () => {
    const WORD = { ...VOCAB, kanji: '木曜日', kana: 'もくようび', meaning: 'Thursday', furigana: null }
    vi.mocked(apiFetch).mockImplementation(async url => ({
      ok: true, status: 200,
      json: async () => ({ results: [String(url).includes(encodeURIComponent('木曜日')) ? WORD : KANJI] }),
    }))
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet term="木" category="kanji" session={{ access_token: 'tok' }} onClose={vi.fn()} />
      </LangProvider>
    )
    await settle(120)
    const dialog = () => document.querySelector('.dict-sheet[role="dialog"]')
    const word = () => dialog().querySelector('.dict-plate__word').textContent
    expect(word()).toBe('木')
    expect(dialog().querySelector('.dict-plate__back')).toBeNull()

    dialog().querySelector('.dict-word').click()
    await settle(140)
    expect(word()).toBe('木曜日')
    // The entry underneath is still there to go back to.
    const back = dialog().querySelector('.dict-plate__back')
    expect(back).toBeTruthy()

    back.click()
    await settle(140)
    expect(word()).toBe('木')
    expect(dialog().querySelector('.dict-plate__back')).toBeNull()
    await screen.unmount()
  })

  // ── The two doors only a shell can honour ──
  // Over a quiz there is no index to move and no room for a second run,
  // so the sheet leaves both out (above). The dictionary screen has
  // both and passes them: the same tap in the catalogue must not open a
  // lesser entry than that tap opened in the dock before plan 090.
  it('opens the radical and the run where the caller can offer them, leaving on the way to the index', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [KANJI] }) })
    const onRadicalClick = vi.fn()
    const onReview = vi.fn()
    const onClose = vi.fn()
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet
          term="木" category="kanji" session={{ access_token: 'tok' }}
          onRadicalClick={onRadicalClick} onReview={onReview} onClose={onClose}
        />
      </LangProvider>
    )
    await settle(120)
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')

    // The run, from the reader's own record: the one card this entry
    // is, which a screen that is not itself a run can board.
    dialog.querySelector('.record--due').click()
    expect(onReview).toHaveBeenCalledWith('kanji_N5_木')
    expect(onClose).not.toHaveBeenCalled()

    // The radical is a door again — and what it opens is the catalogue
    // UNDER this sheet, so the sheet leaves before the index lands.
    const radical = dialog.querySelector('.record--door')
    expect(radical).toBeTruthy()
    radical.click()
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onRadicalClick).toHaveBeenCalledWith(75)
    await screen.unmount()
  })

  it('takes the whole screen on a phone, rising as one sheet', async () => {
    await page.viewport(390, 844)
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [VOCAB] }) })
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet term="食べる" category="vocab" session={{ access_token: 'tok' }} onClose={() => {}} />
      </LangProvider>
    )
    await settle(120)
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')
    const r = dialog.getBoundingClientRect()
    expect(Math.round(r.width)).toBe(vw())
    expect(Math.round(r.height)).toBe(vh())
    expect(getComputedStyle(dialog).borderRadius).toBe('0px')
    expect(getComputedStyle(dialog.querySelector('.dict-entry__close')).display).not.toBe('none')
    await screen.unmount()
  })

  it('says so, and still closes, when the term is not in the dictionary', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [] }) })
    const onClose = vi.fn()
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet term="ｘ" category="vocab" session={{ access_token: 'tok' }} onClose={onClose} />
      </LangProvider>
    )
    await settle(120)
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')
    expect(dialog.textContent).toContain('Not available')
    dialog.querySelector('.btn-secondary').click()
    expect(onClose).toHaveBeenCalledTimes(1)
    await screen.unmount()
  })
})

// ── 文法 — a grammar point on the plate ──────────────────────
// The same plate, read differently: the pattern as the headword, the
// gloss whole as the caption; no speaker, an add roundel where a screen
// can offer one; a body opening on the formation as a formula (plan
// 235), then the two sentences, each under its head; nothing drawn.
// And the sheet opens it by its card id, insisting on the exact row.
const GRAMMAR = {
  type: 'grammar', raw_id: 'grammar_N5_〜てから', level: 'N5',
  pattern: '〜てから', structure: 'verb て-form + から', meaning: 'after doing',
  app_card: { source: 'grammar', level: 'N5', raw_id: 'grammar_N5_〜てから' },
  examples: [
    { jp: '手を洗ってから食べます。', en: 'I eat after washing my hands.',
      furigana: [{ text: '手', reading: 'て' }, { text: 'を' }, { text: '洗', reading: 'あら' }, { text: 'ってから' }, { text: '食', reading: 'た' }, { text: 'べます。' }] },
    { jp: '宿題をしてから寝ました。', en: 'I went to bed after doing my homework.',
      furigana: [{ text: '宿題', reading: 'しゅくだい' }, { text: 'をしてから' }, { text: '寝', reading: 'ね' }, { text: 'ました。' }] },
  ],
  status: { status: 'not_started', total_reviews: 0, correct_reviews: 0, accuracy: null, interval_days: null, next_review: null, due: false },
}
const MINING = () => ({
  loaded: true,
  decksFor: () => [{ id: 7, type: 'grammar', name: '文法' }],
  targetFor: () => ({ id: 7, type: 'grammar', name: '文法' }),
  ensureDeck: vi.fn(),
  mineApp: vi.fn(async () => 1),
  mineCloze: vi.fn(),
  rememberTarget: vi.fn(),
  lastOutcome: null,
})

describe('the plate — a grammar point', () => {
  it('sets the pattern over its whole gloss, with no speaker and no readings, and opens the lesson on its formula', async () => {
    const { root } = await renderEntry(GRAMMAR)
    const plate = root.querySelector('.dict-plate')
    const word = plate.querySelector('.dict-plate__word')
    const caption = plate.querySelector('.dict-plate__caption')
    expect(word.textContent).toBe('〜てから')
    expect(caption.textContent).toBe('after doing')
    expect(word.getBoundingClientRect().bottom).toBeLessThanOrEqual(caption.getBoundingClientRect().top + 1)
    // The formation left the plate, where it was a grey line read as a
    // caption, for the lesson's first section (plan 235): the slot to
    // fill in plain words, then the pattern in the entry's ink.
    expect(plate.querySelector('.dict-plate__structure')).toBeNull()
    expect(plate.textContent).not.toContain('verb')
    const formula = root.querySelector('.gl-sec--structure .gl-formula')
    expect(formula.querySelector('.gl-formula__slot').textContent).toBe('verb て-form')
    const pat = formula.querySelector('.gl-formula__pat')
    expect(pat.textContent).toBe('から')
    expect(getComputedStyle(pat).color).toBe(probe('color', 'color-mix(in srgb, var(--line-jisho) 60%, var(--text-primary))'))
    // A four-character pattern is a word, at the display rung.
    expect(word.classList.contains('dict-plate__word--word')).toBe(true)
    expect(plate.querySelector('.dict-plate__yomi')).toBeNull()
    expect(plate.querySelector('.dict-plate__level').textContent).toBe('N5')
    // No speaker: the ✕ alone when nothing can add.
    expect(plate.querySelector('[aria-label="Listen"]')).toBeNull()
    expect(plate.querySelectorAll('.dict-plate__btn')).toHaveLength(1)
    expect(plate.querySelector('.dict-plate__btn').getAttribute('aria-label')).toBe('Close')
    // The stripe is still 辞書's.
    expect(getComputedStyle(plate.querySelector('.dict-plate__stripe')).backgroundColor).toBe(probe('backgroundColor', 'var(--line-jisho)'))
  })

  it('reads a pattern with a kanji through its furigana, as a word is read, and its formation too', async () => {
    const { root } = await renderEntry({
      ...GRAMMAR, raw_id: 'grammar_N5_〜の中で', pattern: '〜の中で', structure: 'group + の中で',
      pattern_furigana: [{ text: '〜の' }, { text: '中', reading: 'なか' }, { text: 'で' }],
      structure_furigana: [{ text: 'group + の' }, { text: '中', reading: 'なか' }, { text: 'で' }],
    })
    const word = root.querySelector('.dict-plate__word')
    expect(word.querySelectorAll('ruby')).toHaveLength(1)
    expect(word.querySelector('rt').textContent).toBe('なか')
    expect(word.textContent).toBe('〜の中なかで')
    // The formula keeps the formation's reading over its own kanji, cut
    // at the plus: the slot is "group", the pattern の中で under なか.
    expect(root.querySelector('.gl-formula__slot').textContent).toBe('group')
    const pat = root.querySelector('.gl-formula__pat')
    expect(pat.querySelector('rt').textContent).toBe('なか')
    expect(baseText(pat)).toBe('の中で')
    // The reading at the size readings in running text are set at, and
    // the formula under the plate it used to stand on.
    expect(getComputedStyle(pat.querySelector('rt')).fontSize).toBe(probe('fontSize', 'var(--fs-caption)'))
    expect(pat.getBoundingClientRect().top).toBeGreaterThan(word.getBoundingClientRect().bottom)
  })

  it('offers the add roundel where a screen can mine, as a ghost that adds to the remembered deck and says so', async () => {
    const mining = MINING()
    const { root } = await renderEntry(GRAMMAR, { ...NAV(), mining })
    const plate = root.querySelector('.dict-plate')
    const btns = [...plate.querySelectorAll('.dict-plate__actions .dict-plate__btn')]
    expect(btns.map(b => b.getAttribute('aria-label'))).toEqual(['Add', 'Close'])
    const add = btns[0]
    // A glyph, not words: the roundel is the plate's ghost.
    expect(add.querySelector('svg')).toBeTruthy()
    expect(add.textContent.trim()).toBe('')
    expect(getComputedStyle(add).backgroundColor).toBe('rgba(0, 0, 0, 0)')
    // The ＋ opens its menu (plan 093); with no shelf on this plate the
    // deck row is the whole of it, and it is the analyzer's press.
    add.click()
    await settle(30)
    const row = () => document.querySelector('.dict-add-menu__row')
    expect(row().textContent).toBe('Add to a deck')
    row().click()
    await settle(60)
    expect(mining.mineApp).toHaveBeenCalledWith({ deckId: 7, source: 'grammar', level: 'N5', rawId: 'grammar_N5_〜てから', kind: 'grammar' })
    expect(plate.querySelector('.analysis-mine-status').textContent).toBe('In deck')
    // The roundel stays, and the row's name moves on.
    add.click()
    await settle(30)
    expect(row().textContent).toBe('Add to another deck')
    expect(getComputedStyle(plate.querySelector('.analysis-mine-status')).fontSize).toBe(probe('fontSize', 'var(--fs-caption-xs)'))
  })

  it('prints the formula and the two sentences, each under its head, and draws nothing', async () => {
    const { root } = await renderEntry(GRAMMAR)
    const secs = [...root.querySelectorAll('.gl-sec')]
    // A lesson is read, not consulted: its sections are headed (plan
    // 235), one h3 each under the plate's h2. The gloss stays the
    // plate's, said once.
    expect(secs.map(b => b.getAttribute('aria-label'))).toEqual(['Structure', 'Examples'])
    expect([...root.querySelectorAll('h3')].map(h => h.textContent)).toEqual(['Structure', 'Examples'])
    expect(root.querySelector('.dict-formation')).toBeNull()
    expect(root.querySelector('.dict-plate__caption').textContent).toBe('after doing')
    const exs = [...secs[1].querySelectorAll('.dict-ex')]
    expect(exs).toHaveLength(2)
    expect(baseText(exs[0].querySelector('.dict-ex__jp'))).toBe('手を洗ってから食べます。')
    expect(exs[0].querySelector('rt').textContent).toBe('て')
    expect(exs[0].querySelector('.dict-ex__tr').textContent).toBe('I eat after washing my hands.')
    expect(root.querySelector('.dict-form')).toBeNull()
    expect(root.querySelector('.dict-parts')).toBeNull()
    expect(root.querySelector('.dict-words')).toBeNull()
    // Never reviewed: no record.
    expect(root.querySelector('.records')).toBeNull()
  })
})

// The same point once its lesson is written (plan 087): the rule, the
// uses and the neighbours arrive as sections around the sentences, a
// compare row is a door the shell opens (onGrammarClick), and the
// pattern is picked out of its sentences.
const GRAMMAR_RICH = {
  ...GRAMMAR, register: 'polite',
  steps: [{ kind: 'rule', text: 'After **doing** one thing, the next.' }, { kind: 'use', text: '- ordering two actions' }],
  compare: [{ pattern: '〜たあとで', raw_id: 'grammar_N5_〜あとで', level: 'N5', meaning: 'after', text: 'Prefer this for a tight sequence.' }],
  examples: GRAMMAR.examples.map(ex => ({ ...ex, tr: ex.en, en: undefined, furigana: ex.furigana.map(p => (p.text.includes('てから') ? { ...p, highlight: true } : p)) })),
}

describe('the plate — a grammar point with its lesson written', () => {
  it('prints the lesson, then the sentences, then the neighbours, and opens a rival', async () => {
    const onGrammarClick = vi.fn()
    const { root } = await renderEntry(GRAMMAR_RICH, { ...NAV(), onGrammarClick })
    const secs = [...root.querySelectorAll('.gl-sec')]
    // A rival is what you reach for once you have read the rule and
    // seen it work, so it closes the body rather than standing between
    // the reader and the sentences (plan 089).
    expect(secs.map(b => b.getAttribute('aria-label'))).toEqual(['Structure', 'Rule', 'Use', 'Examples', 'Compare'])
    expect([...root.querySelectorAll('.gl-sec__name')].map(h => h.textContent))
      .toEqual(['Structure', 'Rule', 'Use', 'Examples', 'Not to be confused with'])
    // The marks of plan 146 are the heads now; no pair's Japanese half.
    expect(root.querySelector('.dict-mark__jp')).toBeNull()
    expect(secs[1].querySelector('strong').textContent).toBe('doing')
    const door = secs[4].querySelector('.gl-door')
    expect(door.tagName).toBe('BUTTON')
    door.click()
    expect(onGrammarClick).toHaveBeenCalledWith('grammar_N5_〜あとで')
    const ex = secs[3].querySelector('.dict-ex')
    expect(ex.querySelector('.dict-ex__hl').textContent).toBe('ってから')
    expect(ex.querySelector('.dict-ex__tr').textContent).toBe('I eat after washing my hands.')
  })
})

describe('the lookup sheet — a grammar point by its card id', () => {
  it('asks the collection for the id and insists on that row', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [GRAMMAR, { ...GRAMMAR, raw_id: 'grammar_N5_other', pattern: 'ほか' }] }) })
    const onClose = vi.fn()
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet id="grammar_N5_〜てから" category="grammar" session={{ access_token: 'tok' }} onClose={onClose} />
      </LangProvider>
    )
    await settle(120)
    const url = String(vi.mocked(apiFetch).mock.calls.at(-1)[0])
    const q = new URLSearchParams(url.split('?')[1])
    expect(q.get('category')).toBe('grammar')
    expect(q.get('id')).toBe('grammar_N5_〜てから')
    expect(q.get('q')).toBe('')
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')
    // Named by the pattern, not the id it was asked for.
    expect(dialog.getAttribute('aria-label')).toBe('Dictionary: 〜てから')
    expect(dialog.querySelector('.dict-plate__word').textContent).toBe('〜てから')
    expect(dialog.querySelector('.gl-formula')).toBeTruthy()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(onClose).toHaveBeenCalledTimes(1)
    await screen.unmount()
  })

  it('says the use the point has on the line it was opened from (plan 363)', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [GRAMMAR] }) })
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet id="grammar_N5_〜てから" category="grammar" use={{ en: 'the use on this line', fr: 'x', es: 'x' }}
          session={{ access_token: 'tok' }} onClose={() => {}} />
      </LangProvider>
    )
    await settle(120)
    expect(document.querySelector('.dict-sheet .dict-plate__caption').textContent).toBe('the use on this line')
    await screen.unmount()
  })

  it('says so when the page comes back without that id, rather than opening whatever is first', async () => {
    vi.mocked(apiFetch).mockResolvedValue({ ok: true, status: 200, json: async () => ({ results: [{ ...GRAMMAR, raw_id: 'grammar_N5_other', pattern: 'ほか' }] }) })
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet id="grammar_N5_nope" category="grammar" session={{ access_token: 'tok' }} onClose={() => {}} />
      </LangProvider>
    )
    await settle(120)
    const dialog = document.querySelector('.dict-sheet[role="dialog"]')
    expect(dialog.textContent).toContain('Not available')
    expect(dialog.querySelector('.dict-plate__word')).toBeNull()
    await screen.unmount()
  })
})

// ── 割合 — the share of the words that use each reading (plan 177) ──
describe('the readings — each with the share of the words that use it', () => {
  beforeEach(async () => {
    await page.viewport(1099, 900)
    localStorage.removeItem('tsuji.readingsScope')
  })
  afterEach(async () => { await page.viewport(1300, 900) })
  const sheet = () => document.querySelector('.dict-sheet__scrim--over .dict-sheet[role="dialog"]')
  const word = (kanji, kana, level) => ({
    kanji, kana, meaning: kanji, level,
    furigana: [{ text: kanji[0], reading: kana }],
  })
  // 木 as study/kanji_words.py counts it: the course has 20 words, 12 of
  // them read モク; ボク has none. JMdict has 200, ボク among them.
  const SHARED = {
    ...KANJI,
    readings: [
      { reading: 'ボク', words: [word('樹木', 'ぼく', null)] },
      { reading: 'モク', words: [word('木曜日', 'もく', 'N5'), word('木材', 'もく', 'N2')] },
      { reading: 'き', words: [word('木', 'き', 'N5'), word('植木', 'き', null)] },
      { reading: 'こ~', words: [] },
    ],
    reading_shares: { total: 20, whole: 2, readings: { 'モク': 12, 'き': 6 } },
  }
  const ALL = { total: 200, whole: 10, readings: { 'ボク': 120, 'モク': 40, 'き': 30 } }
  const open = async () => {
    const out = await renderEntry(SHARED)
    out.root.querySelector('.dict-plate__more').click()
    await settle()
    return out
  }
  const rows = () => [...sheet().querySelectorAll('.dict-rd')].map(el => ({
    yomi: el.querySelector('.dict-rd__yomi').textContent,
    pct: el.querySelector('.dict-rd__pct')?.textContent,
    tier: el.querySelector('.dict-share__tier')?.textContent,
    words: [...el.querySelectorAll('.dict-word__jp')].map(w => w.textContent),
  }))
  const scopeButtons = () => [...sheet().querySelectorAll('.dict-scope [role="radio"]')]

  it('opens on the course, most used reading first, with its share, its tier and only the course\'s words', async () => {
    await open()
    expect(scopeButtons().map(b => [b.textContent, b.getAttribute('aria-checked')]))
      .toEqual([['Course', 'true'], ['JMdict', 'false']])
    expect(sheet().querySelector('.dict-scope__hint').textContent)
      .toBe('Share of the course\'s 20 words that use each reading.')
    // The gates count the readings with a share; the open one is 音.
    const r = rows()
    expect(r.map(x => x.yomi)).toEqual(['モク'])
    expect(r[0].pct).toBe('60.0%')
    expect(r[0].tier).toBe('Common')
    // Twelve words read モク and two are listed: the caption says so.
    expect(sheet().querySelector('.dict-rd .dict-share__meta').textContent).toContain('12 of 20 words')
    expect(sheet().querySelector('.dict-rd .dict-share__meta').textContent).toContain('2 examples')
    expect(sheet().querySelector('.dict-share__bar i').style.width).toBe('60%')
    // The reading no course word uses is a pill, not a band.
    expect([...sheet().querySelectorAll('.dict-rest__chip')].map(el => el.textContent)).toEqual(['ボク'])
    // The words that are not the course's stay out of it.
    expect(sheet().querySelector('.dict-whole').textContent).toContain('Word read as a whole')
    expect(sheet().querySelector('.dict-whole__pct').textContent).toBe('10.0 %')
  })

  it('counts over all of JMdict on request, asks the backend once, and remembers the choice', async () => {
    const { apiJson } = await import('../../lib/api')
    apiJson.mockClear()
    apiJson.mockResolvedValueOnce(ALL)
    await open()
    scopeButtons()[1].click()
    await settle()
    expect(apiJson).toHaveBeenCalledTimes(1)
    expect(apiJson.mock.calls[0][0]).toBe('/api/dictionary/readings-share?char=%E6%9C%A8')
    expect(rows().map(x => [x.yomi, x.pct, x.tier])).toEqual([
      ['ボク', '60.0%', 'Common'],
      ['モク', '20.0%', 'Common'],
    ])
    // The same sheet's kun gate carries the rest, most used first.
    sheet().querySelectorAll('.dict-gate')[1].click()
    await settle()
    expect(rows().map(x => [x.yomi, x.pct, x.tier])).toEqual([['き', '15.0%', 'Usual']])
    // Every word, not only the course's, under a reading over all of JMdict.
    expect(rows()[0].words).toHaveLength(2)
    expect(localStorage.getItem('tsuji.readingsScope')).toBe('all')
    // Back to the course and out again: no second request.
    scopeButtons()[0].click()
    await settle()
    scopeButtons()[1].click()
    await settle()
    expect(apiJson).toHaveBeenCalledTimes(1)
  })

  it('opens on the scope the learner chose last', async () => {
    localStorage.setItem('tsuji.readingsScope', 'all')
    const { apiJson } = await import('../../lib/api')
    apiJson.mockResolvedValue(ALL)
    await open()
    expect(scopeButtons().map(b => b.getAttribute('aria-checked'))).toEqual(['false', 'true'])
    apiJson.mockResolvedValue({})
  })

  it('says so, and offers JMdict, for a kanji the course has no word for', async () => {
    const PEACH = {
      ...SHARED, kanji: '桃',
      readings: [
        { reading: 'トウ', words: [word('白桃', 'とう', null)] },
        { reading: 'もも', words: [word('桃', 'もも', null)] },
      ],
      reading_shares: { total: 0, whole: 0, readings: {} },
    }
    const { apiJson } = await import('../../lib/api')
    apiJson.mockResolvedValueOnce({ total: 64, whole: 13, readings: { 'トウ': 29, 'もも': 22 } })
    const { root } = await renderEntry(PEACH)
    root.querySelector('.dict-plate__more').click()
    await settle()
    expect(sheet().querySelector('.dict-scope__empty strong').textContent)
      .toBe('No word in the JLPT course uses 桃.')
    expect(sheet().querySelectorAll('.dict-rd')).toHaveLength(0)
    sheet().querySelector('.dict-scope__empty button').click()
    await settle()
    expect(sheet().querySelector('.dict-scope__empty')).toBeNull()
    expect(rows().map(x => [x.yomi, x.pct])).toEqual([['トウ', '45.3%']])
  })

  it('keeps the old list for an entry that carries no counts', async () => {
    const { root } = await renderEntry(KANJI)
    root.querySelector('.dict-plate__more').click()
    await settle()
    expect(sheet().querySelector('.dict-scope')).toBeNull()
    expect(sheet().querySelector('.dict-rd__pct')).toBeNull()
  })
})


// ── An example, broken down in the same sheet (plan 214) ─────────────
// An entry's example sentence is a door: pressed, the sheet steps to
// the sentence word by word (the local tier of /api/phrase/analyze,
// saved nowhere), whose words and rules open into the same stack, ‹
// walking back to the sentence and on to the entry.
const BREAKFAST = {
  text: '朝ご飯を食べました。', available: true,
  tokens: [
    { surface: '朝ご飯', start: 0, end: 3, reading: 'あさごはん', pos: 'noun', kanji_matches: [], grammar: [],
      vocab_match: { level: 'N5', raw_id: 'vocab_N5_朝ご飯_あさごはん', entry: { kanji: '朝ご飯', kana: 'あさごはん', meaning: 'breakfast' }, stats: { status: 'not_started' } } },
    { surface: 'を', start: 3, end: 4, reading: 'を', pos: 'particle', kanji_matches: [], vocab_match: null, grammar: [] },
    { surface: '食べ', start: 4, end: 6, reading: 'たべ', pos: 'verb', kanji_matches: [], grammar: [],
      vocab_match: { level: 'N5', raw_id: 'vocab_N5_食べる_たべる', entry: { kanji: '食べる', kana: 'たべる', meaning: 'to eat' }, stats: { status: 'not_started' } } },
    { surface: 'ました', start: 6, end: 9, reading: 'ました', pos: 'auxiliary', kanji_matches: [], vocab_match: null, grammar: [] },
    { surface: '。', start: 9, end: 10, reading: '', pos: 'symbol', kanji_matches: [], vocab_match: null, grammar: [] },
  ],
  grammar: [],
}

describe('an example, broken down (plan 214)', () => {
  const BREAKFAST_ENTRY = { ...VOCAB, kanji: '朝ご飯', kana: 'あさごはん', meaning: 'breakfast', examples: [], senses: [],
    furigana: [{ text: '朝', reading: 'あさ' }, { text: 'ご' }, { text: '飯', reading: 'はん' }], kanji_parts: [],
    app_card: { source: 'vocab', level: 'N5', raw_id: 'vocab_N5_朝ご飯_あさごはん' } }

  beforeEach(() => {
    vi.mocked(apiFetch).mockImplementation(async url => ({
      ok: true, status: 200,
      json: async () => ({ results: [String(url).includes(encodeURIComponent('朝ご飯')) ? BREAKFAST_ENTRY : VOCAB] }),
    }))
    vi.mocked(apiJson).mockImplementation(async url => (url === '/api/phrase/analyze' ? BREAKFAST : {}))
  })
  afterEach(() => {
    vi.mocked(apiJson).mockReset()
    vi.mocked(apiJson).mockImplementation(async () => ({}))
  })

  it('opens each example as a door, and walks back from a word in it to the entry', async () => {
    await page.viewport(390, 844)
    const screen = await render(
      <LangProvider>
        <DictionaryLookupSheet term="食べる" category="vocab" session={{ access_token: 'tok' }} onClose={() => {}} />
      </LangProvider>
    )
    await settle(120)
    const doors = [...document.querySelectorAll('.dict-ex--door')]
    // Both of the entry's examples: the one under its sense and the one
    // whose sense is not listed.
    expect(doors).toHaveLength(2)
    expect(doors.every(d => d.tagName === 'BUTTON')).toBe(true)
    expect(doors[0].getAttribute('aria-label')).toContain('朝ご飯を食べました。')
    // A button holds phrasing content only: the lines are spans.
    expect(doors[0].querySelector('div')).toBeNull()

    doors[0].click()
    await settle(120)
    const call = vi.mocked(apiJson).mock.calls.find(([url]) => url === '/api/phrase/analyze')
    const body = JSON.parse(call[2].body)
    expect(body).toMatchObject({ phrase: '朝ご飯を食べました。', save: false, deep: false })
    const frame = document.querySelector('.dict-sent')
    expect(frame).not.toBeNull()
    // The example's own translation under the line, and a row per word.
    expect(frame.textContent).toContain('I ate breakfast.')
    expect(frame.textContent).toContain('breakfast')
    expect(frame.querySelector('.dict-plate__back')).not.toBeNull()
    // Saved nowhere and bought from no model: no explanation offered.
    expect(frame.querySelector('.bkd__explain-btn')).toBeNull()

    // A word in it opens its entry on the same stack...
    const row = [...frame.querySelectorAll('button')].find(b => b.textContent.includes('朝ご飯') && b.closest('.dict-sent') && !b.closest('.bkd-line, .anl-line'))
    row.click()
    await settle(120)
    expect(document.querySelector('.dict-sent')).toBeNull()
    expect(document.querySelector('.dict-plate').textContent).toContain('Breakfast')
    // ...and ‹ walks back to the sentence, then to the entry.
    document.querySelector('.dict-plate__back').click()
    await settle(120)
    expect(document.querySelector('.dict-sent')).not.toBeNull()
    document.querySelector('.dict-plate__back').click()
    await settle(120)
    expect(document.querySelector('.dict-sent')).toBeNull()
    expect(document.querySelectorAll('.dict-ex--door')).toHaveLength(2)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(document.documentElement.clientWidth)
    await screen.unmount()
  })

  it('prints an example as before where no shell can open one', async () => {
    const screen = await render(<LangProvider><DictionaryDetail entry={VOCAB} /></LangProvider>)
    expect(document.querySelector('.dict-ex--door')).toBeNull()
    expect(document.querySelectorAll('div.dict-ex')).toHaveLength(2)
    await screen.unmount()
  })
})
