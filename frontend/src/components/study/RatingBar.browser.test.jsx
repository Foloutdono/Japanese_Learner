import { describe, it, expect, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { userEvent } from 'vitest/browser'
import { useState } from 'react'
import { LangProvider } from '../../LangContext'
import RatingBar from './RatingBar'

// Plan 045 — the keyboard contract this whole plan exists to protect.
//
// The buttons are defined best-first and the keyboard handler indexes
// them POSITIONALLY: `QUALITY_BTNS[idx].q` where idx = parseInt(e.key) - 1.
// So "1" means the best answer and the highest digit means the worst,
// regardless of what order the buttons are drawn in on screen.
//
// Plan 045 reordered the bar's VISUAL order to worst-first without
// touching the array or the handler (reversing only the JSX render), so
// this test must keep passing, unchanged, through every later step. If it
// ever starts failing, the array got reversed instead of the rendering,
// and every learner's muscle memory for the digit keys now submits the
// opposite rating with nothing to tell them it happened.
//
// All three bars are pinned. Each shorter one is a longer one with
// buttons left off (domain/ratingScales.js), and the contract that has
// to survive that is "1 is the best answer" — which is the one digit
// anybody has muscle memory for.
//
// Silent audio playback. RatingBar plays a chime on every rating; keep
// the suite quiet and free of autoplay warnings. Spread the real module
// so any other export lib/audio provides stays intact for the component.
vi.mock('../../lib/audio', async importOriginal => ({
  ...(await importOriginal()),
  playCorrect: () => {},
  playWrong: () => {},
}))

// LangProvider fetches /api/translations/{kanji,vocab} on mount -- stub
// fetch so this test stays offline. Same pattern as
// components/analysis/PassageShelf.browser.test.jsx.
globalThis.fetch = vi.fn().mockResolvedValue({
  ok: true,
  status: 200,
  json: async () => ({}),
})

// `scale` is passed explicitly rather than left to the learner's own
// setting: this file is about the keyboard, and reading the setting
// would make it about the profile fetch instead.
function renderBar(props) {
  return render(
    <LangProvider>
      <RatingBar scale="full" {...props} />
    </LangProvider>
  )
}

function press(key) {
  window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
}

describe('RatingBar keyboard contract — six buttons', () => {
  it('"1" rates 5 (Easy)', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate })
    press('1')
    expect(onRate).toHaveBeenCalledWith(5)
  })

  it('"6" rates 0 (Forgot)', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate })
    press('6')
    expect(onRate).toHaveBeenCalledWith(0)
  })

  it('"3" rates 3 (Difficult)', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate })
    press('3')
    expect(onRate).toHaveBeenCalledWith(3)
  })

  it('AZERTY "&" behaves as "1" -> 5', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate })
    press('&')
    expect(onRate).toHaveBeenCalledWith(5)
  })

  it('fires no call when the bar is inactive', async () => {
    const onRate = vi.fn()
    await renderBar({ active: false, onRate })
    press('1')
    press('6')
    expect(onRate).not.toHaveBeenCalled()
  })
})

// Feedback 36: on a computer, the digit that rated a card was typed into
// the next one's field. Rated, the next card is drawn before the browser
// types the key, and a fill-in card's field takes focus as it mounts.
// Real keys (userEvent), so the browser's own typing is what is tested.
describe('RatingBar keeps its digit', () => {
  function Run() {
    const [rated, setRated] = useState(false)
    return (
      <LangProvider>
        {rated
          ? <input aria-label="next answer" autoFocus />
          : <RatingBar scale="full" active onRate={() => setRated(true)} />}
      </LangProvider>
    )
  }

  it('out of the next card\'s field', async () => {
    const screen = await render(<Run />)
    await userEvent.keyboard('1')
    const field = screen.getByRole('textbox', { name: 'next answer' })
    await expect.element(field).toHaveFocus()
    expect(field.element().value).toBe('')
  })

  it('leaves every other key to the field', async () => {
    const onRate = vi.fn()
    const screen = await render(
      <LangProvider>
        <input aria-label="answer" autoFocus />
        <RatingBar scale="full" active onRate={onRate} />
      </LangProvider>,
    )
    const field = screen.getByRole('textbox', { name: 'answer' })
    await expect.element(field).toHaveFocus()
    await userEvent.keyboard('denki')
    expect(onRate).not.toHaveBeenCalled()
    expect(field.element().value).toBe('denki')
  })

  it('out of the answered card\'s own field', async () => {
    const onRate = vi.fn()
    const screen = await render(
      <LangProvider>
        <input aria-label="answer" autoFocus />
        <RatingBar scale="full" active onRate={onRate} />
      </LangProvider>,
    )
    const field = screen.getByRole('textbox', { name: 'answer' })
    await expect.element(field).toHaveFocus()
    await userEvent.keyboard('2')
    expect(onRate).toHaveBeenCalledWith(4)
    expect(field.element().value).toBe('')
  })
})

describe('RatingBar keyboard contract — four buttons', () => {
  // Missed / Almost / Correct / Easy, i.e. qualities 1, 2, 4, 5.
  // Same scale, same words, same digits-from-the-best rule.
  it('"1" rates 5 (Easy) — the best answer this bar can give', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate, scale: 'simple' })
    press('1')
    expect(onRate).toHaveBeenCalledWith(5)
  })

  it('"2" rates 4 (Correct)', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate, scale: 'simple' })
    press('2')
    expect(onRate).toHaveBeenCalledWith(4)
  })

  it('"4" rates 1 (Missed)', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate, scale: 'simple' })
    press('4')
    expect(onRate).toHaveBeenCalledWith(1)
  })

  it('offers no fifth or sixth button to press', async () => {
    // The digits past the end of a shorter bar must do NOTHING rather
    // than fall off the array and rate undefined — which reaches the
    // review endpoint as a null quality.
    const onRate = vi.fn()
    const screen = await renderBar({ active: true, onRate, scale: 'simple' })
    expect(screen.container.querySelectorAll('.rating-bar__btn')).toHaveLength(4)
    press('5')
    press('6')
    expect(onRate).not.toHaveBeenCalled()
  })

  it('draws neither forgot nor difficult', async () => {
    const screen = await renderBar({ active: true, onRate: vi.fn(), scale: 'simple' })
    expect(screen.container.querySelector('.rating-bar__btn--q0')).toBeNull()
    expect(screen.container.querySelector('.rating-bar__btn--q3')).toBeNull()
  })

  it('tells the stylesheet how many segments to wrap', async () => {
    // The phone layout redraws its hairlines for a 2x2 or a 2x3 grid,
    // and nth-child cannot count its own siblings.
    const four = await renderBar({ active: true, onRate: vi.fn(), scale: 'simple' })
    expect(four.container.querySelector('.rating-bar__buttons--4')).not.toBeNull()
    const six = await renderBar({ active: true, onRate: vi.fn(), scale: 'full' })
    expect(six.container.querySelector('.rating-bar__buttons--6')).not.toBeNull()
  })
})

describe('RatingBar keyboard contract — two buttons', () => {
  // Missed / Correct, i.e. qualities 1 and 4 — the same two the other
  // bars carry under the same words, with the judgements between them
  // left off.
  it('"1" rates 4 (Correct) and "2" rates 1 (Missed)', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate, scale: 'binary' })
    press('1')
    expect(onRate).toHaveBeenCalledWith(4)
    press('2')
    expect(onRate).toHaveBeenLastCalledWith(1)
  })

  it('draws exactly the two, and nothing between them', async () => {
    const screen = await renderBar({ active: true, onRate: vi.fn(), scale: 'binary' })
    expect(screen.container.querySelectorAll('.rating-bar__btn')).toHaveLength(2)
    for (const q of [0, 2, 3, 5]) {
      expect(screen.container.querySelector(`.rating-bar__btn--q${q}`)).toBeNull()
    }
    expect(screen.container.querySelector('.rating-bar__buttons--2')).not.toBeNull()
  })

  it('leaves the digits past its end inert', async () => {
    const onRate = vi.fn()
    await renderBar({ active: true, onRate, scale: 'binary' })
    for (const key of ['3', '4', '5', '6']) press(key)
    expect(onRate).not.toHaveBeenCalled()
  })
})

// ── 机 — no key caps below the desk (plan 113) ──
// On the desk each tile prints its digit (keys.desktop.test); this lane
// is 414px wide, a phone's width, where a thumb has no number row and
// the tile keeps its word and its seal alone.
describe('RatingBar below the desk', () => {
  it('prints no keys', async () => {
    await renderBar({ onRate: () => {}, active: true })
    expect(document.querySelectorAll('.rating-bar__btn')).toHaveLength(6)
    expect(document.querySelector('.rating-bar .desk-kbd, .rating-bar kbd')).toBeNull()
  })
})

// 正解 (plan 180): the misses and the passes -- Correct, and Easy on
// the four and the six -- are two groups, in DOM order worst to best, so tab and
// screen-reader order match the screen. Since plan 203 (券売機) both are
// keys of the one make; a pass carries a check where a miss has a lamp.
describe('RatingBar — the passes as keys', () => {
  const qs = nodes => [...nodes].map(b => [...b.classList].find(c => /--q\d$/.test(c)).slice(-1))

  it('keys Correct and Easy on the four, beside Missed and Almost', async () => {
    const screen = await renderBar({ active: true, onRate: vi.fn(), scale: 'simple' })
    const c = screen.container
    expect(qs(c.querySelectorAll('.rating-bar__misses .rating-bar__btn'))).toEqual(['1', '2'])
    expect(qs(c.querySelectorAll('.rating-bar__keys .rating-bar__btn'))).toEqual(['4', '5'])
    expect(c.querySelector('.rating-bar__btn--best').classList.contains('rating-bar__btn--q5')).toBe(true)
    expect(c.querySelector('.rating-bar__btn--q4').classList.contains('rating-bar__btn--key')).toBe(true)
    expect(c.querySelector('.rating-bar__btn--q4 .rating-bar__btn-check')).not.toBeNull()
    expect(c.querySelector('.rating-bar__btn--q4 .rating-bar__btn-lamp')).toBeNull()
  })

  it('keys Correct and Easy on the six, worst to best', async () => {
    const screen = await renderBar({ active: true, onRate: vi.fn(), scale: 'full' })
    const c = screen.container
    expect(qs(c.querySelectorAll('.rating-bar__btn'))).toEqual(['0', '1', '2', '3', '4', '5'])
    expect(qs(c.querySelectorAll('.rating-bar__keys .rating-bar__btn'))).toEqual(['4', '5'])
    expect(c.querySelector('.rating-bar__btn--best').classList.contains('rating-bar__btn--q5')).toBe(true)
  })

  it('keys Correct on the two, beside the one miss', async () => {
    const screen = await renderBar({ active: true, onRate: vi.fn(), scale: 'binary' })
    const c = screen.container
    expect(qs(c.querySelectorAll('.rating-bar__misses .rating-bar__btn'))).toEqual(['1'])
    expect(qs(c.querySelectorAll('.rating-bar__keys .rating-bar__btn'))).toEqual(['4'])
  })
})
