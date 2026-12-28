import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 冊 — a run is a card that opens (plan 370) ────────────────────────
// The owner's pick A of the canvas "Tsuji: the computer version, redrawn",
// in the place of plan 126's three columns of panels. Asked, a run is one
// closed card in the middle of the window; answered, it opens, the question
// on its left page and what is read about it on its right. A head across
// the window says how far the run has come, and the foot holds what is
// pressed: the turn, then the ratings, each saying when the card comes
// back. The phone's side is deskfree.phone.

vi.mock('./lib/audio', async o => ({
  ...(await o()),
  playUi: vi.fn(), playClick: vi.fn(), playCorrect: vi.fn(), playWrong: vi.fn(), playArrival: vi.fn(),
}))
const apiFetch = vi.hoisted(() => vi.fn())
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch,
  apiJson: vi.fn(async () => ({})),
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class extends Error {},
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { StudyStage } = await import('./components/study/StudyStage')
const { SessionPanel } = await import('./components/study/SessionPanel')
const { Flashcard, MCQGrid, MeaningDisplay, CharDisplay } = await import('./components/study/QuizComponents')
const { CardTransition } = await import('./components/study/CardTransition')
const { default: PromptCard } = await import('./components/study/PromptCard')
const { default: RatingBar } = await import('./components/study/RatingBar')
const { default: HintBar } = await import('./components/study/HintBar')
const { DrawingQuiz } = await import('./components/study/DrawingCanvas')
const { default: ReadingsInput } = await import('./components/study/ReadingsInput')
const { startTally, countReview } = await import('./stores/runTally')
const { seedSummary } = await import('./stores/profileSummary')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
const press = key => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const rect = s => $(s).getBoundingClientRect()
// Past what arrives, by its own end: the card dealt, the page that turns.
const landed = () => Promise.all(document.getAnimations()
  .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
  .map(a => a.finished.catch(() => {})))
// A token expression as Chromium computes it, so a size is compared with
// the scale and never a hand-copied constant.
function probe(prop, expr) {
  const el = document.createElement('div')
  el.style[prop] = expr
  document.body.appendChild(el)
  const v = getComputedStyle(el)[prop]
  el.remove()
  return v
}
const LONG = ['Fabriquer · produire · construire · préparer', 'Exercice', 'Test · essai · tentative · expérience · épreuve', 'Résider · vivre · habiter']
const CHOICES = ['gare', 'électricité', 'voiture', 'montagne']
const DAY = 86400

// A learning card as a run serves it: its stage, and per rating when
// the scheduler would bring it back (srs.py's preview_reviews_bulk).
const CARD = {
  card_id: 'kanji_N5_山', stage: 'learning', progress: 0.25,
  review_preview: {
    0: { due_in: 180 }, 1: { due_in: 180 }, 2: { due_in: 600 },
    3: { due_in: 3 * DAY }, 4: { due_in: 21 * DAY }, 5: { due_in: 40 * DAY },
  },
}
const PROGRESS = { total: 24, new: 20, learning: 3, mastered: 1 }

beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockImplementation(async url => {
    const q = new URLSearchParams(String(url).split('?')[1]).get('q')
    return { ok: true, status: 200, json: async () => ({ results: [{ type: 'kanji', kanji: q, kana: 'x', meaning: `meaning of ${q}`, level: 'N5' }] }) }
  })
  seedSummary({ username: 'Aiko', level: 12, xp: 1200, xpPrevLevel: 1000, xpForNext: 1500 })
  startTally('kanji:N5:f2b')
})

function Stage({ records = true, side = <SessionPanel />, card = CARD, keys, trip = null, progress = PROGRESS, children }) {
  return (
    <LangProvider>
      <MemoryRouter>
        <StudyStage
          where="Kanji" sub="N5" onLeave={() => {}} leaveLabel="Kanji" pass={false}
          records={records} side={side} sideLabel="La fiche"
          card={card} keys={keys} progress={progress} trip={trip}
        >
          {children}
        </StudyStage>
      </MemoryRouter>
    </LangProvider>
  )
}
function Card() {
  return (
    <CardTransition className="specimen-card-stage" cardKey="k">
      <PromptCard foot={<span>N5</span>}><span className="probe-kanji">駅</span></PromptCard>
    </CardTransition>
  )
}
// A card that docks its entry on reveal (Space), staged as the runs do.
function Revealing({ card = 'yama', term = '山', category = 'kanji', id }) {
  return (
    <CardTransition className="specimen-card-stage" cardKey={card}>
      <PromptCard foot={<span>N5</span>}>
        <Flashcard
          t={{ keySpace: 'Espace', revealByKey: 'pour révéler', tapToReveal: 'Touche' }}
          resetKey={card}
          front={<span className="probe-front">山</span>}
          back={<span className="probe-back">mountain</span>}
          dictTerm={term}
          dictCategory={category}
          dictId={id}
          session={{ access_token: 't' }}
        />
      </PromptCard>
    </CardTransition>
  )
}

const open = () => getComputedStyle($('.desk-run__side')).display !== 'none'

describe('the card, closed then open', () => {
  it('stands closed and alone in the middle of the window before the answer', async () => {
    await render(<Stage><Revealing /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    await landed()
    expect($('.screen').classList.contains('desk-run--panels')).toBe(true)
    expect(open()).toBe(false)
    const card = rect('.stage')
    const room = rect('.screen')
    expect(Math.abs((card.left + card.right) / 2 - (room.left + room.right) / 2)).toBeLessThan(1)
    expect(card.height).toBeGreaterThan(card.width)
    expect(card.top).toBeGreaterThanOrEqual(rect('.desk-runhead').bottom)
    expect(card.bottom).toBeLessThanOrEqual(rect('.desk-run__foot').top)
    expect(rect('.desk-run__foot').bottom).toBeLessThanOrEqual(window.innerHeight + 1)
    // The columns it replaced, and the strip of level on the floor.
    expect($('.desk-run__left, .lvlbar, .desk-figs')).toBeNull()
  })

  it('opens on the answer: two pages edge to edge, one height, centred', async () => {
    await render(<Stage><Revealing /><RatingBar active onRate={() => {}} /></Stage>)
    await settle()
    press(' ')
    await settle(400)
    await landed()
    expect(open()).toBe(true)
    const [page, side] = [rect('.stage'), rect('.desk-run__side')]
    // One sheet folded: a pixel over each other, never a hair apart (their
    // widths are shares of the window, and the picture showed between two
    // fractions), square where they are bound, shaded alike into the fold,
    // and no shadow of one on the other.
    expect(page.right - side.left).toBeGreaterThanOrEqual(0)
    expect(page.right - side.left).toBeLessThanOrEqual(1.1)
    const [p, s] = ['.stage', '.desk-run__side'].map(q => getComputedStyle($(q)))
    expect([p.borderTopRightRadius, p.borderBottomRightRadius, s.borderTopLeftRadius, s.borderBottomLeftRadius]).toEqual(['0px', '0px', '0px', '0px'])
    const shade = style => style.backgroundImage.match(/linear-gradient\((?:270|90)deg, (rgba?\([^)]*\))/)[1]
    expect(shade(p)).toBe(shade(s))
    expect(s.clipPath).toMatch(/ 0px\)$/)
    expect(Math.abs(page.top - side.top)).toBeLessThanOrEqual(1)
    expect(Math.abs(page.height - side.height)).toBeLessThanOrEqual(1)
    const room = rect('.screen')
    expect(Math.abs((page.left - room.left) - (room.right - side.right))).toBeLessThanOrEqual(1)
    // The page read is the wider of the two for a word.
    expect(side.width).toBeGreaterThan(page.width)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
  })

  it('closes on the next card, its foot where it was', async () => {
    const run = (card, active) => <Stage><Revealing card={card} /><RatingBar active={active} onRate={() => {}} /></Stage>
    const screen = await render(run('yama', false))
    await settle()
    const foot = rect('.desk-run__foot').top
    press(' ')
    await screen.rerender(run('yama', true))
    await settle(400)
    expect(open()).toBe(true)
    expect(Math.abs(rect('.desk-run__foot').top - foot)).toBeLessThanOrEqual(1)
    await screen.rerender(run('kawa', false))
    await settle(400)
    expect(open()).toBe(false)
    expect(Math.abs(rect('.desk-run__foot').top - foot)).toBeLessThanOrEqual(1)
  })
})

describe('the head across the window', () => {
  const parts = () => $$('.desk-runhead__stage').map(el => el.textContent)

  it('says where the run is, and a deck by its three stages, over a track in their share', async () => {
    await render(<Stage><Card /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    expect($('.desk-runhead__name').textContent).toBe('Kanji')
    expect($('.desk-runhead__sub').textContent).toBe('N5')
    expect(parts().map(p => p.match(/^\d+/)[0])).toEqual(['20', '3', '1'])
    const widths = $$('.desk-runhead__part').map(p => p.getBoundingClientRect().width)
    expect(widths[0] / widths[1]).toBeCloseTo(20 / 3, 0)
    expect(Math.round(rect('.desk-runhead').width)).toBe(Math.round(rect('.screen').width))
  })

  it('counts a run that has a length on its track, and the rides as they are rated', async () => {
    await render(<Stage trip={{ done: 6, of: 24 }}><Card /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    const track = $('.desk-runhead__track')
    expect(track.getAttribute('role')).toBe('progressbar')
    expect(track.getAttribute('aria-valuenow')).toBe('6')
    expect(track.getAttribute('aria-valuemax')).toBe('24')
    expect($('.desk-runhead__far').textContent).toMatch(/^6.*24/)
    // Nothing rated yet: no share to print, and no zero.
    expect($('.desk-runhead__figs').textContent).not.toContain('%')
    countReview({ quality: 4, xp: 12, entry: { term: '駅', category: 'kanji', session: {} } })
    await settle(700)
    expect($('.desk-runhead__figs').textContent).toContain('100%')
    expect($('.desk-runhead__xp').textContent).toContain('+12')
    expect(rect('.desk-runhead__fill').width / track.getBoundingClientRect().width).toBeCloseTo(0.25, 1)
  })

  it('lists the keys behind its ?, the card\'s and the readings drill\'s own', async () => {
    const listed = () => $$('.run-help .desk-keys__item').map(el => el.textContent)
    const screen = await render(<Stage><Card /></Stage>)
    await settle()
    expect(listed()).toHaveLength(3)
    expect(listed().join()).toContain('C')
    await screen.unmount()
    await render(<Stage keys="readings"><Card /></Stage>)
    await settle()
    expect(listed()).toEqual([',Espaceajoute une lecture', 'Entréevalide', 'Échapquitte le trajet'])
  })
})

describe('the ratings in the foot', () => {
  it('are not there before the answer, and say when the card comes back after it', async () => {
    const run = active => <Stage><Revealing /><RatingBar active={active} onRate={() => {}} /></Stage>
    const screen = await render(run(false))
    await settle()
    expect($('.rating-bar')).toBeNull()
    await screen.rerender(run(true))
    await settle()
    const keys = $$('.desk-run__foot > .rating-bar .rating-bar__btn')
    expect(keys).toHaveLength(4)
    expect(keys.map(k => k.querySelector('.desk-kbd').textContent)).toEqual(['4', '3', '2', '1'])
    expect(keys.map(k => k.getAttribute('aria-keyshortcuts'))).toEqual(['4', '3', '2', '1'])
    // The four-button bar is qualities 1, 2, 4 and 5 (domain/ratingScales).
    expect(keys.map(k => k.querySelector('.desk-when').textContent)).toEqual(['3 min', '10 min', '3 sem.', '6 sem.'])
    expect(keys.map(k => k.querySelector('.sr-only').textContent)).toEqual(['dans 3 min', 'dans 10 min', 'dans 3 sem.', 'dans 6 sem.'])
    for (const k of keys) {
      expect(k.scrollWidth, k.textContent).toBeLessThanOrEqual(k.clientWidth + 1)
      expect(k.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight)
    }
    // Across the two pages, all of one width.
    const widths = keys.map(k => Math.round(k.getBoundingClientRect().width))
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThanOrEqual(1)
  })

  it('holds the hints beside the turn until the card is answered', async () => {
    await render(
      <Stage>
        <HintBar available={['indice_1']} active={[]} onToggle={() => {}} />
        <Revealing />
      </Stage>
    )
    await settle()
    const toggle = $('.desk-run__foot .study-assist__toggle')
    expect(toggle.getAttribute('aria-keyshortcuts')).toBe('C')
    expect($('.desk-run__foot').textContent).toMatch(/Espace/)
    expect($('.stage .study-assist')).toBeNull()
  })
})

describe('the card\'s details', () => {
  it('are sealed before the reveal and are the page beside the card after it', async () => {
    await render(<Stage><Revealing /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    expect($('.desk-run__side > .desk-sealed')).not.toBeNull()
    expect($('.desk-entry')).toBeNull()
    press(' ')
    await settle(400)
    expect($('.desk-sealed')).toBeNull()
    const entry = $('.desk-run__side .desk-entry .dict-entry--band')
    expect(entry).not.toBeNull()
    expect(entry.textContent.toLowerCase()).toContain('meaning of 山')
    // On the page itself: no panel of its own on it.
    expect(getComputedStyle(entry).borderTopWidth).toBe('0px')
    const side = rect('.desk-run__side')
    const box = entry.getBoundingClientRect()
    expect(box.left).toBeGreaterThanOrEqual(side.left)
    expect(box.right).toBeLessThanOrEqual(side.right)
  })

  it('open an example on the same page, its ‹ over the breakdown', async () => {
    apiFetch.mockImplementation(async () => ({
      ok: true, status: 200,
      json: async () => ({ results: [{
        type: 'vocab', kanji: '週間', kana: 'しゅうかん', meaning: 'week', level: 'N5',
        senses: [{ number: 1, glossary: 'week' }],
        examples: [{ jp: '二週間休みます。', en: 'I am off for two weeks.', sense_number: 1 }],
      }] }),
    }))
    await render(<Stage><Revealing term="週間" category="vocab" /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    press(' ')
    await settle(400)
    $('.dict-ex--door').click()
    await settle(200)
    const sent = $('.desk-run__side .desk-entry > .dict-sent')
    expect(sent).not.toBeNull()
    const side = rect('.desk-run__side')
    const head = rect('.dict-sent__head')
    expect(head.top).toBeGreaterThanOrEqual(side.top)
    expect(rect('.dict-sent__body').top).toBeGreaterThanOrEqual(head.bottom)
    expect(sent.getBoundingClientRect().right).toBeLessThanOrEqual(side.right)
  })

  // A kanji the learner has met, with its stroke sheet and more words
  // than a laptop's column holds beside it.
  function dockKanji(words) {
    const word = i => ({ kanji: `山${i}`, kana: 'やま', meaning: `word ${i}`, level: 'N5', furigana: [{ text: '山', reading: 'やま' }, { text: String(i) }] })
    apiFetch.mockImplementation(async () => ({
      ok: true, status: 200,
      json: async () => ({ results: [{
        type: 'kanji', kanji: '山', kana: 'サン・やま', meaning: 'mountain', level: 'N5',
        stroke_count: 3, radical: 46, radical_glyph: '山', radical_name: 'やま', svg_url: '/kanjivg/05c71.svg',
        status: { status: 'learning', total_reviews: 2, correct_reviews: 2, accuracy: 100, interval_days: 0, next_review: '2026-09-25T08:00:00Z', due: true },
        vocab_examples: Array.from({ length: words }, (_, i) => word(i)),
      }] }),
    }))
  }

  it('keep the learner\'s two figures and leave the schedule to the keys', async () => {
    dockKanji(2)
    await render(<Stage><Revealing /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    press(' ')
    await settle(400)
    const figures = $$('.dict-entry__top .records > .record')
    expect(figures.map(f => f.querySelector('.record__label').textContent)).toEqual(['Précision', 'Révisions'])
    // One row of two, across the panel, once the page lies flat: while it
    // turns in, its far edge stands higher than its near one.
    await expect.poll(() => {
      const [a, b] = figures.map(f => f.getBoundingClientRect().top)
      return Math.abs(b - a)
    }).toBeLessThan(0.5)
  })

  it('scroll the page rather than shrink the stroke sheet', async () => {
    dockKanji(12)
    await render(<Stage><Revealing /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    press(' ')
    await settle(400)
    const sheet = $('.dict-entry--band .dict-form__sheet')
    expect(sheet.getBoundingClientRect().height).toBeGreaterThanOrEqual(2 * parseFloat(probe('fontSize', 'var(--fs-specimen-glyph)')) - 1)
    // The page scrolls, not the entry in it, and the question's page stays.
    const side = $('.desk-run__side')
    expect(getComputedStyle(side).overflowY).toBe('auto')
    expect(side.scrollHeight).toBeGreaterThan(side.clientHeight)
    const page = $('.stage')
    expect(page.scrollHeight).toBeLessThanOrEqual(page.clientHeight + 1)
  })

  // A grammar point's pattern is a phrase, not a glyph: beside its
  // formation and gloss it took the band's width and left them a word
  // a line. It stacks, each register the plate's whole width.
  it('stack a long grammar pattern over its gloss rather than beside it', async () => {
    apiFetch.mockImplementation(async () => ({
      ok: true, status: 200,
      json: async () => ({ results: [{
        type: 'grammar', raw_id: 'N5_naidekudasai', pattern: '〜ないでください', structure: 'verb ない-form + でください',
        meaning: 'ne faites pas..., s’il vous plaît', level: 'N5',
      }] }),
    }))
    await render(<Stage><Revealing card="nai" term={null} category="grammar" id="N5_naidekudasai" /><RatingBar active={false} onRate={() => {}} /></Stage>)
    await settle()
    press(' ')
    await settle(400)
    const word = rect('.dict-entry--band .dict-plate__word')
    const caption = rect('.dict-entry--band .dict-plate__caption')
    const row = rect('.dict-entry--band .dict-plate__row')
    // The marks over the pattern over its gloss; the formation opens the
    // lesson in the panel under it (plan 235).
    expect($('.dict-entry--band .dict-plate__structure')).toBeNull()
    expect(caption.top).toBeGreaterThanOrEqual(word.bottom - 1)
    expect(row.bottom).toBeLessThanOrEqual(word.top + 1)
    // The gloss reads in a line or two, not a word a line.
    const lineHeight = parseFloat(getComputedStyle($('.dict-entry--band .dict-plate__caption')).lineHeight)
    expect(caption.height).toBeLessThanOrEqual(2 * lineHeight + 1)
  })
})

describe('the choices under the card', () => {
  // The owner's report: a kanji's four glosses, each a list of synonyms,
  // stood under a laptop's floor and the column scrolled.
  it('fit the page with the card, with no scroll', async () => {
    await render(
      <Stage>
        <HintBar available={['indice_1']} active={['indice_1']} onToggle={() => {}} />
        <Card />
        <MCQGrid choices={LONG} correct="Exercice" selected={null} answered={false} onAnswer={() => {}} />
        <RatingBar active={false} onRate={() => {}} />
      </Stage>
    )
    await settle(400)
    await landed()
    const stage = $('.stage')
    expect(stage.scrollHeight).toBeLessThanOrEqual(stage.clientHeight + 1)
    expect(rect('.mcq-list').top).toBeGreaterThanOrEqual(rect('.prompt-card').bottom)
    expect(rect('.mcq-list').right).toBeLessThanOrEqual(rect('.stage').right)
    expect($$('.mcq-row').at(-1).getBoundingClientRect().bottom).toBeLessThanOrEqual(rect('.stage').bottom)
    // The kanji still reads as a specimen on the card.
    expect(rect('.probe-kanji').bottom).toBeLessThanOrEqual(rect('.prompt-card').bottom)
  })

  // The card's two corners: what it is to the learner at one, where it is
  // from at the other, whatever stands under it.
  it.each([
    ['choices', <MCQGrid key="m" choices={CHOICES} correct="gare" selected={null} answered={false} onAnswer={() => {}} />],
    ['a writing board', <DrawingQuiz key="d" kanji="急" resetKey="k" onValidate={() => {}} />],
  ])('leave the card its two corners over %s', async (_, under) => {
    await render(
      <Stage>
        <CardTransition className="specimen-card-stage" cardKey="k" stage="learning">
          <PromptCard foot={<span>N4</span>}><span className="probe-kanji">急</span></PromptCard>
        </CardTransition>
        {under}
      </Stage>
    )
    await settle(400)
    await landed()
    const [page, mark, foot] = [rect('.stage'), rect('.stage-mark'), rect('.prompt-card__foot')]
    expect(mark.left).toBeGreaterThanOrEqual(page.left)
    expect(foot.right).toBeLessThanOrEqual(page.right)
    expect(Math.abs(mark.top - foot.top)).toBeLessThan(20)
    expect(mark.right).toBeLessThan(foot.left)
    // The glyph clear of both: the corners stand in the page's margins.
    const range = document.createRange()
    range.selectNodeContents($('.probe-kanji'))
    const glyph = range.getBoundingClientRect()
    expect(glyph.left >= mark.right || glyph.top >= mark.bottom - 1).toBe(true)
    expect(glyph.right <= foot.left || glyph.top >= foot.bottom - 1).toBe(true)
  })
})

describe('the writing board on the page', () => {
  // The board takes what the prompt and its buttons leave of the page,
  // and the page never scrolls (it was sized off the window once, and Show
  // the answer stood under the fold). The prompt is KanjiRun's: the
  // meaning, its second sense and the reading.
  function Draw() {
    return (
      <Stage>
        <CardTransition className="specimen-card-stage" cardKey="k">
          <PromptCard foot={{ left: 'N4 漢字', right: 'Tracer le kanji' }}>
            <MeaningDisplay meaning="Tribu, famille" size={32} />
            <div className="quiz-subtitle">(ゾク)</div>
          </PromptCard>
        </CardTransition>
        <DrawingQuiz kanji="族" onValidate={() => {}} resetKey="k" />
        <RatingBar active={false} onRate={() => {}} />
      </Stage>
    )
  }

  it('fits the prompt, a square board and its buttons without scrolling', async () => {
    await render(<Draw />)
    await settle(400)
    const stage = $('.stage')
    expect(stage.scrollHeight).toBeLessThanOrEqual(stage.clientHeight + 1)
    const board = rect('.canvas-board')
    expect(Math.round(board.width)).toBe(Math.round(board.height))
    // On the lane's 800px window, a mouse's worth of board rather than
    // a thumbnail.
    expect(board.height).toBeGreaterThanOrEqual(160)
    // The eraser beside Show the answer, small, on one row under the card.
    const show = rect('.drawing-quiz__validate')
    const erase = rect('.drawing-quiz__clear')
    expect(erase.top).toBeCloseTo(show.top, 0)
    expect(erase.left).toBeGreaterThanOrEqual(show.right)
    expect(erase.width).toBeLessThan(show.width / 2)
    expect(rect('.drawing-quiz__card').bottom).toBeLessThanOrEqual(show.top)
    expect(show.bottom).toBeLessThanOrEqual(rect('.stage').bottom + 1)
    // The 田 guide quarters the board.
    const grid = rect('.canvas-grid')
    expect(grid.width).toBeCloseTo(board.width, 0)
  })

  it('stands the board on the smaller side of its room, to its cap', async () => {
    // The room is what the page leaves, so a taller window is a taller
    // room and a bigger board, until the 440px cap.
    await render(<Draw />)
    await settle(400)
    const board = rect('.canvas-board')
    const room = rect('.canvas-field')
    expect(board.height).toBeCloseTo(Math.min(room.height, room.width, 440), 0)
    expect(board.top).toBeGreaterThanOrEqual(room.top - 1)
    expect(board.bottom).toBeLessThanOrEqual(room.bottom + 1)
  })

  it('keeps the board still when the answer is shown, Show the answer keeping its room', async () => {
    await render(<Draw />)
    await settle(400)
    // Past the stage's own arrival (@keyframes arrive, a 10px rise): read
    // on its way, the board stands lower before than after.
    await Promise.all($('.stage').getAnimations().map(a => a.finished.catch(() => {})))
    const before = rect('.canvas-board')
    $('.drawing-quiz__validate').click()
    await settle(200)
    const stage = $('.stage')
    expect(stage.scrollHeight).toBeLessThanOrEqual(stage.clientHeight + 1)
    const after = rect('.canvas-board')
    expect(after.top).toBeCloseTo(before.top, 0)
    expect(after.height).toBeCloseTo(before.height, 0)
    // The eraser stays where it was.
    expect($('.drawing-quiz__clear')).not.toBeNull()
    // Kept, but unseen and out of reach.
    const spent = $('.drawing-quiz__validate')
    expect(getComputedStyle(spent).visibility).toBe('hidden')
    expect(spent.disabled).toBe(true)
    expect(spent.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('the page beside, where there is none', () => {
  it('keeps the page alone on a failed batch', async () => {
    await render(<Stage side={null} card={null}><p>error</p></Stage>)
    await settle()
    expect($('.desk-run__side')).toBeNull()
    expect(rect('.stage').width).toBeGreaterThan(400)
  })

  it('lists the misses at the end of a run, each opening its entry', async () => {
    countReview({ quality: 1, xp: 1, entry: { term: '駅', category: 'kanji', session: {} } })
    await render(<Stage card={null} side={<SessionPanel done />}><p>done</p></Stage>)
    await settle()
    const chips = $$('.desk-run__side .desk-misses .desk-miss')
    expect(chips.map(c => c.textContent)).toEqual(['駅'])
    chips[0].click()
    await settle(250)
    expect($('.desk-entry').textContent.toLowerCase()).toContain('meaning of 駅')
  })
})

describe('the readings drill on the page', () => {
  // The kanji, its box of readings a kind, Valider.
  const READINGS = {
    on: [{ reading: 'シュ', display: 'シュ' }, { reading: 'ス', display: 'ス' }],
    kun: [{ reading: 'ぬし', display: 'ぬし' }, { reading: 'おも', display: 'おも' }, { reading: 'あるじ', display: 'あるじ' }],
  }
  function Readings() {
    return (
      <Stage keys="readings">
        <CardTransition className="specimen-card-stage" cardKey="k">
          <PromptCard foot={{ left: 'N4 漢字', right: 'Lectures' }}><CharDisplay char="主" size={100} /></PromptCard>
        </CardTransition>
        <ReadingsInput readings={READINGS} submitted={false} onSubmit={() => {}} />
        <RatingBar active={false} onRate={() => {}} />
      </Stage>
    )
  }

  it('stands Valider on the boxes\' axis, and fits the page', async () => {
    await render(<Readings />)
    await settle(400)
    const group = rect('.readings-input__group')
    const submit = rect('.readings-input__submit')
    expect(submit.left).toBeCloseTo(group.left, 0)
    expect(submit.width).toBeCloseTo(group.width, 0)
    const stage = $('.stage')
    expect(stage.scrollHeight).toBeLessThanOrEqual(stage.clientHeight + 1)
  })
})
