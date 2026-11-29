import { describe, it, expect } from 'vitest'
import { render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import '../../index.css'
import { InlineReveal } from './QuizComponents'
import { ReadingShares } from './Readings'
import ReadingsInput from './ReadingsInput'

// ── 割合 on the study card (plan 177) ─────────────────────────────
// The card prints the four readings the course uses most, each with the
// share of the course's words that use it and nothing else under it (no
// bar), the two registers kept, and counts the rest as "+N". A kanji the
// course never uses keeps the numbered list it had.

const KANA = 'セイ・ショウ・い.きる・い.かす・う.まれる・き・なま'
const SHARES = {
  total: 55, whole: 3,
  readings: { 'セイ': 27, 'ショウ': 8, 'い.きる': 4, 'い.かす': 1, 'う.まれる': 1, 'き': 2, 'なま': 4 },
}
const T = { readingsOnName: '音読み', readingsKunName: '訓読み', readingsMore: n => `${n} de plus` }
const settle = (ms = 120) => new Promise(r => setTimeout(r, ms))
const $$ = s => [...document.querySelectorAll(s)]
const text = el => el.textContent

describe('the study card\'s top readings', () => {
  async function show(shares) {
    await render(
      <LangProvider>
        <div style={{ width: 300 }}>
          <InlineReveal t={T} kana={KANA} shares={shares} isLarge main={<span>Vie</span>} />
        </div>
      </LangProvider>,
    )
    await settle()
  }

  it('prints the four most used, each with its share, in their registers', async () => {
    await show(SHARES)
    const groups = $$('.reading-shares .reading-group')
    expect(groups.map(g => text(g.querySelector('.reading-group__label')))).toEqual(['音読み', '訓読み'])
    expect(groups.map(g => $$('.reading-share__text').filter(el => g.contains(el)).map(text)))
      .toEqual([['セイ', 'ショウ'], ['い.きる', 'なま']])
    expect($$('.reading-share__pct').map(text)).toEqual(['49,1%', '14,5%', '7,3%', '7,3%'])
    expect(text(document.querySelector('.reading-group__more'))).toBe('+3')
    expect(document.querySelector('.reading-group__more').title).toBe('3 de plus')
  })

  it('draws the share alone: no bar, and no numbering', async () => {
    await show(SHARES)
    expect(document.querySelector('.reading-share__bar')).toBeNull()
    expect(document.querySelector('.reading-group__item-index')).toBeNull()
    expect($$('.reading-share').every(el => el.children.length === 2)).toBe(true)
  })

  it('sets two equal shares on the same footing', async () => {
    await show(SHARES)
    const [a, b] = $$('.reading-share').slice(2).map(el => el.querySelector('.reading-share__pct'))
    expect(text(a)).toBe(text(b))
    expect(getComputedStyle(a).color).toBe(getComputedStyle(b).color)
  })

  it('keeps the numbered list for a kanji the course never uses, or a card with no counts', async () => {
    for (const shares of [{ total: 0, whole: 0, readings: {} }, undefined]) {
      document.body.innerHTML = ''
      await show(shares)
      expect(document.querySelector('.reading-shares')).toBeNull()
      expect($$('.reading-group__item-index').length).toBeGreaterThan(0)
    }
  })
})

describe('ReadingShares on its own', () => {
  it('renders nothing where no reading has a word', async () => {
    const { container } = await render(
      <LangProvider><ReadingShares kana={KANA} shares={{ total: 4, whole: 4, readings: {} }} onLabel="On" kunLabel="Kun" /></LangProvider>,
    )
    expect(container.querySelector('.reading-shares')).toBeNull()
  })
})

// Plan 338: a kanji whose reading is its own katakana twin (二 / ニ) says
// it in romaji, on the card and nowhere else.
describe('a reading that looks like its kanji', () => {
  async function card(glyph, kana, shares) {
    await render(
      <LangProvider>
        <div style={{ width: 300 }}>
          <InlineReveal t={T} kana={kana} shares={shares} glyph={glyph} isLarge main={<span>Deux</span>} />
        </div>
      </LangProvider>,
    )
    await settle()
  }
  const NI = { total: 10, whole: 3, readings: { 'ニ': 4, 'ふた': 3 } }

  it('prints ni beside ニ and nothing beside ふた', async () => {
    await card('二', 'ニ・ジ・ふた・ふた.つ', NI)
    expect($$('.reading-share__text').map(text)).toEqual(['ニni', 'ふた'])
    expect($$('.reading-romaji').map(text)).toEqual(['ni'])
  })

  it('does the same on the plain list, where no word counts the readings', async () => {
    await card('二', 'ニ・ジ・ふた', null)
    expect($$('.reading-group__item-text').map(text)).toEqual(['ニni', 'ジ', 'ふた'])
  })

  it('says it on the checked answer of the typed readings drill too', async () => {
    const entry = (reading, display) => ({ reading, display })
    await render(
      <LangProvider>
        <ReadingsInput
          kanji="二" submitted onSubmit={() => {}}
          readings={{ on: [entry('ニ', 'ニ'), entry('ジ', 'ジ')], kun: [entry('ふた', 'ふた')] }}
        />
      </LangProvider>,
    )
    expect($$('.readings-input__chip--missed .reading-romaji').map(text)).toEqual(['ni'])
    expect($$('.reading-romaji')).toHaveLength(1)
  })

  it('adds nothing to a kanji whose readings are not its twin', async () => {
    await card('日', 'ニチ・ジツ・ひ', null)
    expect($$('.reading-romaji')).toHaveLength(0)
  })
})
