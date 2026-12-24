import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { page } from 'vitest/browser'
import { cleanup, render } from 'vitest-browser-react'
import { MemoryRouter } from 'react-router-dom'
import { LangProvider } from '../../LangContext'
import en from '../../locales/en/index.js'
import '../../index.css'

// ── Hints under the thumb (plan 361) ─────────────────────────────────
// The owner's pick of the canvas "Tsuji — the two bars": on a phone the
// run's head is one row, the hints stand in the rating bar's slot until
// the card is answered, what was pressed in the head is behind its three
// dots, and the balance is on the floor.

vi.mock('../../lib/api', async o => ({ ...(await o()), apiFetch: vi.fn(async () => ({ ok: true, json: async () => ({}) })), apiJson: vi.fn(async () => ({})) }))
vi.mock('../../lib/supabase', () => ({ supabase: { auth: { getSession: async () => ({ data: { session: null } }) } } }))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })

const { StudyStage } = await import('./StudyStage')
const { default: RatingBar } = await import('./RatingBar')
const { RunFloor } = await import('./RunConsole')
const { seedCredits } = await import('../../stores/credits')
const { isSpeakOnReveal, toggleSpeakOnReveal } = await import('../../lib/audio')

const settle = (ms = 80) => new Promise(r => setTimeout(r, ms))
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const box = s => $(s).getBoundingClientRect()
const CARD = { card_id: 'vocab_N5_来月_らいげつ' }

function Run({ answered = false, hints = ['indice_3', 'indice_1'], active = [], onToggle = () => {}, menu = {} }) {
  return (
    <LangProvider>
      <MemoryRouter>
        <StudyStage
          where="Vocabulary N5" sub="Word → meaning" leaveLabel="Vocabulary" onLeave={() => {}} records
          report={answered ? { card: CARD } : null} menu={{ speaks: true, session: { access_token: 'tok' }, ...menu }}
        >
          <div className="prompt-card" style={{ flex: 1 }} />
          <RatingBar active={answered} onRate={() => {}} hints={answered ? null : { available: hints, active, onToggle }} />
        </StudyStage>
      </MemoryRouter>
    </LangProvider>
  )
}

beforeEach(() => { localStorage.setItem('lang', 'en') })
afterEach(async () => { cleanup(); localStorage.clear(); await page.viewport(390, 844) })

describe('the hints', () => {
  it('stand in the ratings\' slot, wide keys a thumb reaches, and leave the card where it was', async () => {
    const onToggle = vi.fn()
    const { rerender } = await render(<Run onToggle={onToggle} active={['indice_1']} />)
    await settle(500) // past the stage's arrival
    const keys = $$('.hint-key')
    // The choices first, whatever order the card's payload has them in.
    expect(keys.map(k => k.dataset.hint)).toEqual(['indice_1', 'indice_3'])
    expect(keys.map(k => k.getAttribute('aria-pressed'))).toEqual(['true', 'false'])
    const slot = box('.rating-bar')
    for (const k of keys) {
      const r = k.getBoundingClientRect()
      expect(r.height).toBeGreaterThanOrEqual(44)
      expect(r.top).toBeGreaterThanOrEqual(slot.top)
      expect(r.bottom).toBeLessThanOrEqual(slot.bottom)
      expect(k.scrollWidth).toBeLessThanOrEqual(k.clientWidth)
    }
    expect(Math.abs(keys[0].getBoundingClientRect().width - keys[1].getBoundingClientRect().width)).toBeLessThan(1)
    expect(getComputedStyle($('.rating-bar__btn')).visibility).toBe('hidden')
    expect($('.rating-bar').getAttribute('aria-hidden')).toBe('false')
    keys[1].click()
    expect(onToggle).toHaveBeenCalledWith('indice_3')
    // Nothing between the head and the card.
    expect($('.study-assist')).toBeNull()
    expect(Math.round(box('.prompt-card').top - box('.stage__head').bottom)).toBe(8)

    const card = box('.prompt-card')
    await rerender(<Run answered />)
    await settle(300)
    expect($('.hint-key')).toBeNull()
    expect(getComputedStyle($('.rating-bar__btn')).visibility).toBe('visible')
    expect(box('.prompt-card').top).toBe(card.top)
    expect(box('.prompt-card').height).toBe(card.height)
  })

  it('fit three at 360px, and leave the slot empty on a card that offers none', async () => {
    await page.viewport(360, 780)
    const { rerender } = await render(<Run hints={['indice_1', 'indice_2', 'indice_3']} />)
    await settle()
    expect($$('.hint-key')).toHaveLength(3)
    for (const k of $$('.hint-key')) expect(k.scrollWidth).toBeLessThanOrEqual(k.clientWidth)
    await rerender(<Run hints={[]} />)
    await settle()
    expect($('.hint-keys')).toBeNull()
    expect($('.rating-bar').classList.contains('rating-bar--idle')).toBe(true)
  })
})

describe('the three dots', () => {
  it('hold how the run goes, and what is done to the card once it is answered', async () => {
    const toggle = vi.fn()
    const { rerender } = await render(<Run menu={{ writing: { on: false, toggle } }} />)
    await settle()
    const more = $('.stage__more')
    expect(more.getAttribute('aria-label')).toBe(en.runMore)
    more.click()
    await settle(300)
    expect($$('.run-menu [data-action]').map(r => r.dataset.action)).toEqual(['speak-on-reveal', 'writing-drill', 'personalize'])
    expect($$('.run-menu__cap').map(c => c.textContent)).toEqual([en.deskRunLabel])
    for (const r of $$('.run-menu .sheet-row')) expect(r.getBoundingClientRect().height).toBeGreaterThanOrEqual(56)
    // A switch is its whole row, and the sheet stays for it.
    const speak = $('[data-action="speak-on-reveal"]')
    expect(speak.getAttribute('aria-checked')).toBe('true')
    speak.click()
    await settle()
    expect(isSpeakOnReveal()).toBe(false)
    expect($('[data-action="speak-on-reveal"]').getAttribute('aria-checked')).toBe('false')
    toggleSpeakOnReveal()
    $('[data-action="writing-drill"]').click()
    expect(toggle).toHaveBeenCalled()

    await rerender(<Run answered />)
    await settle()
    expect($$('.run-menu__cap').map(c => c.textContent)).toEqual([en.runMoreCard, en.deskRunLabel])
    expect($$('.run-menu [data-action]').map(r => r.dataset.action))
      .toEqual(['report-open', 'set-aside-open', 'speak-on-reveal', 'personalize'])
  })
})

describe('the floor', () => {
  it('ends on the balance, a door 44px high, where a card is paid for', async () => {
    seedCredits({ balance: 4, cap: 120 })
    const onPass = vi.fn()
    const { rerender } = await render(<LangProvider><RunFloor onPass={onPass} /></LangProvider>)
    await settle()
    const bal = $('.run-floor__bal')
    expect(bal.textContent).toBe('4')
    expect(bal.classList.contains('run-floor__bal--low')).toBe(true)
    expect(bal.getBoundingClientRect().height).toBe(44)
    expect(bal.getAttribute('aria-label')).toContain(en.pvpCredits(4))
    bal.click()
    expect(onPass).toHaveBeenCalled()
    await rerender(<LangProvider><RunFloor /></LangProvider>)
    await settle()
    expect($('.run-floor__bal')).toBeNull()
  })
})
