import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from './LangContext'
import './index.css'

// ── 机 — a run fits a laptop (plans 115, 370) ─────────────────────────
// The desktop lane is 1100×800, a laptop's window. A card with four
// choices used to run its fourth choice down to ~870px, and answering
// collapsed the three unused rows. On the desk the choices stand under the
// card on its page, the unused rows keep their place, and a writing drill
// sets its board under the prompt. At a section run's end the page lists
// the cards that went badly, each opening its entry. The phone's side is
// deskfree.phone.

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
const { MCQGrid } = await import('./components/study/QuizComponents')
const { CardTransition } = await import('./components/study/CardTransition')
const { DrawingQuiz } = await import('./components/study/DrawingCanvas')
const { default: PromptCard } = await import('./components/study/PromptCard')
const { default: RatingBar } = await import('./components/study/RatingBar')
const { RunFoot } = await import('./components/study/RunFoot')
const { startTally, countReview } = await import('./stores/runTally')

const settle = (ms = 150) => new Promise(r => setTimeout(r, ms))
// Past what arrives (the card dealt, the page turned), by its own end.
const landed = () => Promise.all(document.getAnimations()
  .filter(a => a.effect?.getComputedTiming().iterations !== Infinity)
  .map(a => a.finished.catch(() => {})))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const CHOICES = ['gare', 'électricité', 'voiture', 'montagne']

beforeEach(() => {
  apiFetch.mockReset()
  apiFetch.mockImplementation(async url => {
    const q = new URLSearchParams(String(url).split('?')[1]).get('q')
    return { ok: true, status: 200, json: async () => ({ results: [{ type: 'kanji', kanji: q, kana: 'x', meaning: `meaning of ${q}`, level: 'N5' }] }) }
  })
})

function Stage({ children, done = false }) {
  return (
    <LangProvider>
      <MemoryRouter>
        <StudyStage where="Kanji" onLeave={() => {}} leaveLabel="Kanji" pass={false} records done={done} side={<SessionPanel done={done} />} sideLabel="This run">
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
function McqRun({ answered = false }) {
  return (
    <Stage>
      <Card />
      <MCQGrid choices={CHOICES} correct="gare" selected={answered ? 'voiture' : null} answered={answered} onAnswer={() => {}} />
      <RatingBar active={answered} onRate={() => {}} />
    </Stage>
  )
}

describe('a run on a laptop', () => {
  it('stacks the choices under the card, all four in the page', async () => {
    await render(<McqRun />)
    await settle()
    await landed()
    const card = $('.quiz-card-stage').getBoundingClientRect()
    const list = $('.mcq-list').getBoundingClientRect()
    const page = $('.stage').getBoundingClientRect()
    expect(list.top).toBeGreaterThanOrEqual(card.bottom)
    expect(list.right).toBeLessThanOrEqual(page.right)
    const rows = $$('.mcq-row')
    expect(rows).toHaveLength(4)
    expect(rows[3].getBoundingClientRect().bottom).toBeLessThanOrEqual(page.bottom)
    expect(page.bottom).toBeLessThanOrEqual(window.innerHeight)
  })

  it('keeps the choices where they were when one is picked', async () => {
    const screen = await render(<McqRun />)
    await settle(600)
    await landed()
    const picked = $$('.mcq-row')[2].getBoundingClientRect().top
    await screen.rerender(<McqRun answered />)
    await settle(500)
    expect($$('.mcq-row--filler')).toHaveLength(2)
    expect(Math.round($$('.mcq-row')[2].getBoundingClientRect().top)).toBe(Math.round(picked))
    expect(getComputedStyle($('.mcq-row--filler')).visibility).toBe('hidden')
  })

  it('sets a writing board under its prompt, as wide as it', async () => {
    await render(
      <Stage>
        <Card />
        <DrawingQuiz kanji="駅" onValidate={() => {}} resetKey="k" />
        <RatingBar active={false} onRate={() => {}} />
      </Stage>
    )
    await settle()
    await landed()
    const prompt = $('.quiz-card-stage').getBoundingClientRect()
    const board = $('.drawing-quiz').getBoundingClientRect()
    expect(board.top).toBeGreaterThanOrEqual(prompt.bottom)
    expect(Math.abs(board.width - prompt.width)).toBeLessThan(2)
  })
})

describe('the page at a run\'s end', () => {
  it('lists the cards that went badly, each opening its entry', async () => {
    startTally('kanji:N5:f2b')
    countReview({ quality: 1, xp: 1, entry: { term: '駅', category: 'kanji', session: {} } })
    countReview({ quality: 5, xp: 9, entry: { term: '川', category: 'kanji', session: {} } })
    countReview({ quality: 2, xp: 1, entry: { term: '山', category: 'kanji', session: {} } })
    await render(<Stage done><p className="probe-done">done</p></Stage>)
    await settle()
    const chips = $$('.desk-misses .desk-miss')
    expect(chips.map(c => c.textContent)).toEqual(['駅', '山'])
    expect($('.desk-run__note')).toBeNull()
    expect($('.desk-entry')).toBeNull()
    chips[1].click()
    await settle(250)
    expect(chips[1].getAttribute('aria-pressed')).toBe('true')
    expect($('.desk-entry').textContent.toLowerCase()).toContain('meaning of 山')
  })

  it('prints a grammar miss by its pattern, not a blank chip (plan 123)', async () => {
    startTally('grammar:N5:f2b')
    countReview({ quality: 1, xp: 1, entry: { id: 'grammar_N5_〜てください', category: 'grammar', label: '〜てください', session: {} } })
    await render(<Stage done><p>done</p></Stage>)
    await settle()
    expect($$('.desk-misses .desk-miss').map(c => c.textContent)).toEqual(['〜てください'])
  })

  it('keeps no zero records for a run that had nothing to rate (plan 123)', async () => {
    startTally('kanji:N5:f2b')
    await render(<Stage done><p>done</p></Stage>)
    await settle()
    expect($('.desk-runhead__figs').textContent).not.toMatch(/%|^0/)
    expect($('.desk-run__note')).toBeNull()
  })

  it('says nothing more on a run with no misses', async () => {
    startTally('kanji:N5:f2b')
    countReview({ quality: 4, xp: 5, entry: { term: '川', category: 'kanji', session: {} } })
    await render(<Stage done><p>done</p></Stage>)
    await settle()
    expect($('.desk-misses')).toBeNull()
    expect($('.desk-run__note')).toBeNull()
    expect($('.desk-runhead__figs').textContent).toMatch(/^1 .*100%.*\+5 XP/)
  })
})

// ── plans 123, 370 — what moves a run on, in one place ──
// A run's foot (comprehension's Next, a tour's gate) stood under what it
// answered, wherever that ended. A run asks RunFoot for it, and on the desk
// it stands in the frame's foot, under the pages, with the turn and the
// ratings: a hand has one place to press.
describe('what moves the run on', () => {
  it('stands in the foot under the pages, at any height of page', async () => {
    const run = rows => (
      <Stage>
        <div className="qrows">
          {Array.from({ length: rows }, (_, i) => <p key={i} style={{ height: '60px', margin: 0 }}>{i}</p>)}
        </div>
        <RunFoot><button type="button" className="btn-primary">Next</button></RunFoot>
      </Stage>
    )
    const screen = await render(run(2))
    await settle(600)
    const next = () => $('.desk-run__foot .btn-primary').getBoundingClientRect()
    expect($('.stage .btn-primary')).toBeNull()
    const top = next().top
    expect(top).toBeGreaterThanOrEqual($('.stage').getBoundingClientRect().bottom)
    expect(next().bottom).toBeLessThanOrEqual(window.innerHeight)
    // A text taller than the page scrolls in it.
    await screen.rerender(run(14))
    await settle()
    expect(Math.round(next().top)).toBe(Math.round(top))
    expect($('.stage').scrollHeight).toBeGreaterThan($('.stage').clientHeight)
  })
})
