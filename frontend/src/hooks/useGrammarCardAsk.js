import { useAsk } from './useAsk'
import { grammarSentence, grammarSentenceTr } from '../domain/cardShape'
import { grammarCardAsk } from '../domain/ask'

// ── 問 and the breakdown on a grammar card (plan 338) ─────────────────
// What Today's run and the grammar run share for a card that says a
// sentence: the sentence itself (read aloud on the reveal, taken apart
// by the breakdown's sheet) and the asking about it. One definition, so
// the two runs cannot disagree on what a card says or on what a question
// about it carries.
//
//   card      the card on the stage, normalized
//   entry     Construire's useBuild entry (its verdict brings the sentence)
//   selected  the choice taken on a Choisir or fill-in card
//   answered  the card is answered
//   level     the run's level, for a card that carries none
//
// Returns
//   sentence   what the card says, or null (a flip card of a rule)
//   breakdown  { sentence, translation } for the reveal corner, or null
//   asking     the run's useAsk, mode "grammar_card"
//   target     { key, context, open }: the card's thread (domain/ask)
export function useGrammarCardAsk({ session, card, entry = null, selected = null, answered = false, level = '' }) {
  const asking = useAsk(session, 'grammar_card')
  const sentence = card ? grammarSentence(card, entry?.verdict) : null
  const translation = card ? grammarSentenceTr(card, entry?.verdict) : null
  // What the learner gave: Construire's pieces, or a choice's text.
  const typed = entry?.values?.filter(v => v?.trim()).join(' / ')
  const answer = typed || (typeof selected === 'string' ? selected : '')
  const target = grammarCardAsk(card, { sentence, tr: translation, answered, answer, level })
  const breakdown = sentence ? { sentence, translation } : null
  return { sentence, breakdown, asking, target }
}
