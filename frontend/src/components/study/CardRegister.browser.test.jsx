// Two cards of one face (明日: あした, あす) name their register (plan 376).
import { describe, it, expect } from 'vitest'
import { render } from 'vitest-browser-react'
import '../../index.css'
import CardPrompt from './CardPrompt'
import { LangProvider } from '../../LangContext'
import fr from '../../locales/fr'

const ASU = {
  card_id: 'vocab_N4_明日_あす', source: 'builtin_vocab', mode: 'vocab.flashcard.f2b', direction: 'f2b',
  kanji: '明日', kana: 'あす', meaning: 'demain (soutenu)', register: 'formal', registers: ['neutral', 'formal'], hints: {},
}

const PAIR = { names: ['Courant', 'Soutenu'], asked: 'Soutenu', said: 'Registre demandé\u00a0: Soutenu' }

async function ask(card, props = {}) {
  const screen = await render(
    <LangProvider><CardPrompt card={card} t={fr} session={{ access_token: 'tok' }} {...props} /></LangProvider>
  )
  const pair = screen.container.querySelector('.card-register')
  return pair && {
    names: [...pair.children].map(n => n.textContent),
    asked: pair.querySelector('.card-register__name--asked').textContent,
    said: pair.getAttribute('aria-label'),
  }
}

describe('a word card whose face is shared', () => {
  it('shows the pair and the register it asks, both ways and on the reading card', async () => {
    expect(await ask(ASU)).toEqual(PAIR)
    expect(await ask({ ...ASU, mode: 'vocab.flashcard.b2f', direction: 'b2f' })).toEqual(PAIR)
    expect(await ask({ ...ASU, mode: 'vocab.word_reading' })).toEqual(PAIR)
  })

  it('shows it over the choices too', async () => {
    const choices = [{ kanji: '明日', kana: 'あす', meaning: 'demain' }]
    expect(await ask({ ...ASU, hints: { indice_1: choices } }, { activeHints: ['indice_1'] })).toEqual(PAIR)
  })

  it('says nothing on any other card', async () => {
    expect(await ask({ ...ASU, register: null })).toBeNull()
  })
})
