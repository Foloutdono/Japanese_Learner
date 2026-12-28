import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from './LangContext'
import tours from './testing/grammarTour.json'
import './index.css'

// ── 発見 on the desk (plans 187f, 370) ──────────────────────────────
// A point never met opens on its tour on the run's two pages: the stop on
// the left one, under its line of stops -- where the learner is, named,
// and how each one behind went, a dot -- and on the right the plate, its
// lines sealed until each is found and the examples at the terminus, over
// the asking. The gate is in the foot under both. The run is ridden from
// the keyboard alone -- Enter for the gate, a digit for a tile. The
// fixture is か's tour as the backend serves it (study/grammar_tour.py),
// in English.

vi.mock('./lib/audio', async o => ({
  ...(await o()), playKana: vi.fn(), playClick: vi.fn(), playUi: vi.fn(), speakJapanese: vi.fn(),
  speakLine: vi.fn(async () => true), stopSpeaking: vi.fn(),
}))
vi.mock('./stores/credits', async o => ({
  ...(await o()),
  useCredits: () => ({ balance: 24, cap: 50, dailyRefill: 30, nextCreditAt: null, plan: 'free', unlimited: false, enforced: false }),
}))
vi.mock('./stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 1, lanes: [], next_due: null }, failed: false }),
  refreshToday: vi.fn(),
  seedTodaySummary: vi.fn(),
}))
vi.mock('./lib/reviews', () => ({ postReview: vi.fn(async () => ({})), staleCards: vi.fn(async () => []), reviewsSettled: vi.fn(async () => {}) }))
const apiJson = vi.hoisted(() => vi.fn())
vi.mock('./lib/api', () => ({
  api: p => p,
  apiFetch: vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ total: 1, new: 1, learning: 0, mastered: 0, due_now: 0 }) })),
  apiJson,
  apiJsonWithTimeout: vi.fn(async () => ({})),
  apiUpload: vi.fn(),
  ApiError: class ApiError extends Error { constructor(status) { super(); this.status = status } },
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { apiFetch } = await import('./lib/api')
const { default: TodayRun } = await import('./screens/TodayRun')
const { default: GrammarRun } = await import('./screens/GrammarRun')

const KA = tours.ka
const LANE = { id: 's~grammar~N5~grammar.ladder', kind: 'section', source: 'grammar', deck: 'N5', mode: 'grammar.ladder' }
const CARD = {
  card_id: 'grammar_N5_か', raw_id: 'grammar_N5_か', mode: 'grammar.ladder', exercise: 'grammar.flashcard.f2b', rung: 0,
  direction: 'f2b', grammar: 'か', structure: 'sentence + か', meaning: 'question marker', stage: 'new',
  review_preview: null, hints: {}, source: 'grammar', lane: LANE,
  lesson: { register: 'polite', steps: [{ kind: 'rule', text: KA.rule }], compare: [], examples: KA.look, tour: KA },
}

const settle = (ms = 250) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const key = k => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }))
const stop = () => $('.desk-run .tour--desk').dataset.stop
const route = name => $(`.tour-route__stop[data-stop="${name}"]`)
// A twist per notion (plan 189), each a stop of its own.
const twistAt = () => Number($('.desk-run .tour--desk').dataset.twist)
const routeTwist = i => $(`.tour-route__stop[data-twist="${i}"]`)

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('lang', 'en')
  apiJson.mockReset()
  let batch = 0
  apiJson.mockImplementation(async url => {
    if (String(url).startsWith('/api/grammar/cards')) {
      batch += 1
      return { cards: batch === 1 ? [CARD] : [] }
    }
    if (!String(url).startsWith('/api/today/cards')) return {}
    batch += 1
    return { cards: batch === 1 ? [CARD] : [] }
  })
})
afterEach(() => { localStorage.removeItem('lang') })

function mount() {
  return render(
    <LangProvider>
      <MemoryRouter initialEntries={['/today/run']}>
        <Routes>
          <Route path="/today" element={<div className="gate-probe">gate</div>} />
          <Route path="/today/run" element={<TodayRun session={{ access_token: 'tok' }} />} />
        </Routes>
      </MemoryRouter>
    </LangProvider>
  )
}

describe('the tour on the desk’s two pages', () => {
  it('stands the stop under its line on one page, and the plate on the other', async () => {
    await mount()
    await settle(400)
    expect($('.desk-run--panels')).not.toBeNull()
    expect(stop()).toBe('look')
    // The phone's track gives way to the line of stops, on the page.
    expect($('.tour--desk .tour__track')).toBeNull()
    expect($$('.stage .tour-route__stop').map(s => s.querySelector('.tour-route__name, .sr-only').textContent))
      .toEqual(['Look', 'Guess', 'Found', KA.scene.place_caption, ...KA.twists.map(tw => tw.notion), 'The quiz', 'Results'])
    expect($$('.tour-route__name').map(n => n.textContent)).toEqual(['Look'])
    expect(route('look').getAttribute('aria-current')).toBe('step')

    const right = $('.desk-run__side .tour-ledger')
    expect(right.querySelector('.tour-ledger__pattern').textContent).toBe('か')
    // The rule, a line per twist under its notion, the neighbour.
    expect(right.querySelectorAll('.tour-ledger__line')).toHaveLength(KA.twists.length + 2)
    expect(right.querySelectorAll('.tour-ledger__line--sealed')).toHaveLength(KA.twists.length + 2)
    expect(right.querySelector('.tour-ledger__later')).toBeTruthy()

    // The two pages side by side, inside the window; the gate under them.
    // The page slides to its place as the spread opens: measured once there,
    // the right one lies a pixel over it.
    await Promise.all(['.stage', '.desk-run__side'].flatMap(q => $(q).getAnimations()).map(a => a.finished))
    const [page, side] = ['.stage', '.desk-run__side'].map(s => $(s).getBoundingClientRect())
    expect(page.right - side.left).toBeGreaterThanOrEqual(0)
    expect(page.right - side.left).toBeLessThanOrEqual(1.1)
    expect(side.right).toBeLessThanOrEqual(window.innerWidth)
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(window.innerWidth)
    const gate = $('.desk-run__foot .btn-depart').getBoundingClientRect()
    expect(gate.top).toBeGreaterThanOrEqual(page.bottom)
    expect(gate.bottom).toBeLessThanOrEqual(window.innerHeight)
  })

  it('composes each stop as one card in the column’s middle (plan 206)', async () => {
    await mount()
    await settle(400)
    // The card is the run's: at a card's height, the stop's room shared
    // above and below it rather than the card drawn down the column.
    const composed = () => {
      const body = $('.tour--desk .tour__body').getBoundingClientRect()
      const leaf = $('.tour--desk .tour-leaf').getBoundingClientRect()
      const last = $('.tour--desk .tour__body').lastElementChild.getBoundingClientRect()
      expect(leaf.height).toBeLessThanOrEqual(body.height)
      expect(Math.abs((leaf.top - body.top) - (body.bottom - last.bottom))).toBeLessThanOrEqual(2)
    }
    // The look's three sentences fill the column; the shorter stops are
    // where an empty middle used to be.
    key('Enter')
    await settle()
    key(String(KA.guesses.findIndex(g => g.correct) + 1))
    await settle()
    key('Enter')
    await settle()
    expect(stop()).toBe('found')
    composed()
    expect($('.tour--desk .tour-leaf--found .tour-pattern').textContent).toBe('か')
    // Through the scene to the first usage: its sentence a step up from
    // the phone's, at --fs-heading.
    key('Enter')
    await settle()
    key('Enter')
    await settle()
    key(String(KA.scene.ask.choices.findIndex(c => c.correct) + 1))
    await settle()
    key('Enter')
    await settle()
    key('Enter')
    await settle()
    expect(stop()).toBe('twist')
    composed()
    expect(getComputedStyle($('.tour--desk .tour-leaf__mid--spec .dict-ex__jp')).fontSize).toBe('27.2px')
  })

  it('is ridden from the keyboard, each stop saying how it went and the plate filling in', async () => {
    await mount()
    await settle(400)
    key('Enter')
    await settle()
    expect(stop()).toBe('guess')
    // A stop behind is a checked dot, its name kept for a pointer.
    expect(route('look').querySelector('.tour-route__dot svg')).toBeTruthy()
    expect(route('look').title).toBe('Look')

    // A wrong guess by its digit, checked by Enter: a miss in the wrong
    // ink while the guess is still in hand.
    const wrong = KA.guesses.findIndex(g => !g.correct && g.answer)
    key(String(wrong + 1))
    await settle()
    expect($(`[data-guess="${wrong}"]`).getAttribute('aria-checked')).toBe('true')
    key('Enter')
    await settle()
    const res = route('guess').querySelector('.tour-route__res')
    expect(res.textContent).toBe('1 miss')
    expect(route('guess').querySelector('.tour-route__dot--no')).toBeTruthy()

    key(String(KA.guesses.findIndex(g => g.correct) + 1))
    await settle()
    key('Enter')
    await settle()
    expect(stop()).toBe('found')
    // Passed, the tries are said to a screen reader, on a checked dot.
    expect(route('guess').querySelector('.tour-route__dot--no')).toBeNull()
    expect(route('guess').textContent).toBe('Guess1 miss')
    // The rule is found: the plate's first line opens.
    const lines = () => $$('.tour-ledger__line')
    expect(lines()[0].classList.contains('tour-ledger__line--sealed')).toBe(false)
    expect(lines()[1].classList.contains('tour-ledger__line--sealed')).toBe(true)

    key('Enter')
    await settle()
    expect(stop()).toBe('scene')
    expect(route('scene').getAttribute('aria-current')).toBe('step')
    key('Enter')
    await settle()
    key(String(KA.scene.ask.choices.findIndex(c => c.correct) + 1))
    await settle()
    key('Enter')
    await settle()
    key('Enter')
    await settle()
    expect(route('scene').querySelector('.tour-route__dot svg')).toBeTruthy()
    for (const [i, twist] of KA.twists.entries()) {
      expect(stop()).toBe('twist')
      expect(twistAt()).toBe(i)
      expect(routeTwist(i).getAttribute('aria-current')).toBe('step')
      key(String(twist.choices.findIndex(c => c.correct) + 1))
      await settle()
      key('Enter')
      await settle()
      expect(routeTwist(i).querySelector('.tour-route__dot svg')).toBeTruthy()
      // The twist's line opens under its notion.
      expect(lines()[i + 1].classList.contains('tour-ledger__line--sealed')).toBe(false)
      expect(lines()[i + 1].querySelector('.tour-ledger__notion').textContent).toBe(twist.notion)
      key('Enter')
      await settle()
    }
    // The last twist answered, the neighbour opens too.
    expect(lines().every(l => !l.classList.contains('tour-ledger__line--sealed'))).toBe(true)

    // The quiz, every question right, its score on the line as it goes.
    for (const [i, q] of KA.quiz.entries()) {
      expect(stop()).toBe('quiz')
      key(String(q.choices.findIndex(c => c.correct) + 1))
      await settle()
      key('Enter')
      await settle()
      expect(route('quiz').querySelector('.tour-route__res').textContent).toBe(`${i + 1}/${KA.quiz.length}`)
      key('Enter')
      await settle()
    }

    expect(stop()).toBe('terminus')
    // The examples open at the terminus.
    expect($('.tour-ledger__later')).toBeNull()
    expect($$('.tour-ledger__examples .dict-ex')).toHaveLength(KA.look.length - 1)

    key('Enter')
    await settle(400)
    const post = apiJson.mock.calls.find(c => c[0] === '/api/grammar/tour')
    expect(JSON.parse(post[2].body)).toEqual({
      raw_id: 'grammar_N5_か', tries: 1, helped: false, quiz_right: KA.quiz.length, quiz_total: KA.quiz.length,
    })
    // Boarded: the card, and the run's own page back.
    expect($('.tour')).toBeNull()
    expect($('.tour-route__stops')).toBeNull()
    expect($('.tour-ledger')).toBeNull()
    expect($('.prompt-card')).toBeTruthy()
  }, 20000)

  it('leaves Enter to a field and to the control the keyboard is on', async () => {
    await mount()
    await settle(400)
    key('Enter')
    await settle()
    // Tabbed onto a guess: Enter is the guess's own, not the gate's.
    const guess = $('[data-guess="0"]')
    guess.focus()
    guess.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
    await settle()
    expect(stop()).toBe('guess')
  })

  it('stands on the grammar station’s own run too', async () => {
    await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/learn/grammar/N5/grammar.ladder']}>
          <Routes>
            <Route path="/learn/grammar/:level/:mode" element={<GrammarRun session={{ access_token: 'tok' }} />} />
          </Routes>
        </MemoryRouter>
      </LangProvider>
    )
    await settle(400)
    expect(stop()).toBe('look')
    expect($('.stage .tour-route__stops')).not.toBeNull()
    expect($('.desk-run__side .tour-ledger')).not.toBeNull()
    key('Enter')
    await settle()
    expect(stop()).toBe('guess')
    expect(route('guess').getAttribute('aria-current')).toBe('step')
  })
})

// 問 in the tour (plan 204): the practice runs' asking, at the foot of the
// plate's page, sealed until the stop's question is answered.
describe('the asking in the tour', () => {
  it('stands sealed under the plate, opens on the rule found and asks as the tour', async () => {
    await mount()
    await settle(400)
    const ask = () => $('.desk-run__side > .desk-ask')
    expect(ask()).not.toBeNull()
    expect(ask().classList.contains('desk-ask--sealed')).toBe(true)
    expect(ask().querySelector('.desk-ask__field').disabled).toBe(true)
    expect(ask().querySelector('.desk-ask__hint').textContent).toBe('Questions open once this stop is answered.')

    key('Enter')
    await settle()
    key(String(KA.guesses.findIndex(g => g.correct) + 1))
    await settle()
    key('Enter')
    await settle()
    expect(stop()).toBe('found')
    expect(ask().classList.contains('desk-ask--sealed')).toBe(false)

    // On the page, inside the window.
    const panel = $('.desk-run__side').getBoundingClientRect()
    expect(ask().getBoundingClientRect().bottom).toBeLessThanOrEqual(panel.bottom + 1)

    apiFetch.mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ answer: '「か」 makes it a question.', left: 39 }) }))
    const field = ask().querySelector('.desk-ask__field')
    field.focus()
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
    setter.call(field, 'why ka?')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    await settle(50)
    // Enter in the field asks; it never presses the tour's gate.
    ask().querySelector('.desk-ask__send').click()
    await settle()
    expect(stop()).toBe('found')
    const call = apiFetch.mock.calls.find(c => c[0] === '/api/ask')
    const body = JSON.parse(call[2].body)
    expect(body.mode).toBe('grammar')
    expect(body.sentence).toBe(KA.look.map(ex => ex.jp).join('\n'))
    expect(body.point.startsWith('か — ')).toBe(true)
    expect(ask().querySelector('.desk-ask__a').textContent).toContain('makes it a question')
  })
})
