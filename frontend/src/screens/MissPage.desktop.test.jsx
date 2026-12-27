import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { LangProvider } from '../LangContext'
import '../index.css'

// At the desk the page after a miss (plan 367) is a dialog in the
// middle, and the hands are on the keys: a digit rated the card, Enter
// goes on, and no digit reaches the card under the page.

vi.mock('../lib/audio', async o => ({ ...(await o()), playClick: vi.fn(), playWrong: vi.fn(), playCorrect: vi.fn() }))
const ANALYSIS = {
  available: true, explanation: '', grammar: [],
  tokens: [
    { surface: '誰', start: 0, end: 1, reading: 'だれ', pos: 'pronoun', furigana: [{ text: '誰', reading: 'だれ' }], kanji_matches: [],
      vocab_match: { level: 'N5', raw_id: 'vocab_N5_誰_だれ', entry: { word: '誰', meaning: 'qui' }, stats: { status: 'not_started', due: false } } },
    { surface: 'ですか。', start: 1, end: 5, reading: 'ですか。', pos: 'auxiliary', furigana: [{ text: 'ですか。' }], vocab_match: null, kanji_matches: [] },
  ],
}
vi.mock('../lib/api', async o => ({
  ...(await o()),
  apiFetch: vi.fn(async path => ({ ok: true, json: async () => (String(path).includes('/phrase/analyze') ? ANALYSIS : { results: [], total: 0 }) })),
}))
globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({}) })
const { MissPage } = await import('../components/study/MissPage')
const { default: RatingBar } = await import('../components/study/RatingBar')

const settle = (ms = 100) => new Promise(r => setTimeout(r, ms))
const card = { card_id: 'vocab_N5_誰_だれ', kanji: '誰', kana: 'だれ', meaning: 'qui' }
const help = { example: { jp: '誰ですか。', segments: [{ text: '誰', highlight: true }, { text: 'ですか。' }], tr: 'Qui est-ce ?' } }

beforeEach(() => { localStorage.setItem('lang', 'fr') })

describe('the page after a miss, at the desk', () => {
  it('stands its Continue under Enter, and keeps the digits from the card', async () => {
    const onClose = vi.fn()
    const onRate = vi.fn()
    await render(
      <LangProvider>
        <RatingBar active onRate={onRate} scale="simple" />
        <MissPage card={card} help={help} session={{ access_token: 't' }} onClose={onClose} />
      </LangProvider>,
    )
    await settle()
    expect(document.activeElement.dataset.action).toBe('miss-continue')
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }))
    expect(onRate).not.toHaveBeenCalled()
    // A word of one kanji: its sentence, and no other row.
    expect(document.querySelectorAll('.miss-page .cstrip__row')).toHaveLength(1)
    document.activeElement.click()
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes one layer an Escape: the entry, the breakdown, then itself', async () => {
    const onClose = vi.fn()
    await render(
      <LangProvider>
        <MissPage card={card} help={help} session={{ access_token: 't' }} onClose={onClose} />
      </LangProvider>,
    )
    await settle()
    const escape = async () => {
      (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      await settle()
    }
    const layers = () => document.querySelectorAll('[role="dialog"]').length
    document.querySelector('.miss-page [data-action="strip-breakdown"]').click()
    await settle(250)
    expect(layers()).toBe(2)
    const breakdown = document.querySelectorAll('[role="dialog"]')[1];
    [...breakdown.querySelectorAll('button')].find(b => b.textContent.includes('誰')).click()
    await settle(250)
    expect(layers()).toBe(3)
    await escape()
    expect(layers(), 'the entry alone').toBe(2)
    await escape()
    expect(layers(), 'the breakdown alone').toBe(1)
    expect(onClose).not.toHaveBeenCalled()
    await escape()
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
