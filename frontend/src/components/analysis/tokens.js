import { coversToken } from './grammarSpans'
import { kanaToRomaji } from '../../lib/romaji'
import { weld } from '../../locales/frenchSpacing'

// The token's state and reading on a sentence line, shared by the
// breakdown's layouts and the desk's subtitle line (plan 134). A module
// of its own, like rows.js: a component file exports components only.

// Mirrors study/analysis.py's _CONTENT_POS + unknown_count predicate
// exactly, so "the single unknown Token" identified here for i+1
// emphasis is provably the same one the backend counted.
export const CONTENT_POS = new Set(['noun', 'verb', 'adjective', 'adverb'])
export function isUnknownToken(tok) {
  const status = tok.vocab_match?.stats?.status
  return CONTENT_POS.has(tok.pos)
    && Boolean(tok.vocab_match)
    && ['not_started', 'new'].includes(status)
    // A JMdict pool word (plan 148) the learner never took up counts as
    // off-deck on the server, not unknown: the course does not teach it.
    && !(isPoolWord(tok) && status === 'not_started')
}

// A word past the course: the JMdict pool's card (plan 148), with no
// JLPT level. It has a meaning and can go in a deck, like a deck word.
export function isPoolWord(tok) {
  return Boolean(tok?.vocab_match?.pool)
}

// The token's state on the line (canvas AnalyzerResult): a word the
// SRS says the learner has mastered, one being learned (or due back),
// one never started, one the course has no card for (a proper noun,
// JMdict-only vocabulary, since plan 363 a pronoun or an interjection
// too), and a particle or a mark — which carries no rule at all. The
// state is a 2px rule under the word in the state's own ink, never an
// ink change on the word itself.
//
// A JMdict pool word (plan 148) keeps the off-deck rule until the
// learner takes it up, whatever its part of speech: 真っさら (a
// な-adjective's stem, which the tokenizer leaves unnamed) and さらば (an
// interjection) are words with a meaning and a card, not scaffolding.
const RULE_POS = new Set(['particle', 'auxiliary', 'copula', 'expression'])
const MARK_POS = new Set(['symbol', 'punctuation'])
const HAS_KANJI = /[一-龯々]/
const JAPANESE = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}ー]/u
export function tokState(tok) {
  const status = tok.vocab_match?.stats?.status
  if (status === 'mastered') return 'mastered'
  if (status === 'learning' || status === 'due') return 'learning'
  if (isPoolWord(tok) && (!status || status === 'not_started')) return 'offdeck'
  if (status) return 'unknown'
  if (CONTENT_POS.has(tok.pos)) return 'offdeck'
  // (any word, since plan 363: あんた, a pronoun, and え, an interjection,
  // were drawn as scaffolding, with no rule and nothing to press)
  return tok.pos && !RULE_POS.has(tok.pos) && isWritten(tok) ? 'offdeck' : 'particle'
}

// Whether a token is a part of what the line says -- a word, a particle,
// an ending -- and not a mark, a blank, or a word of a song in Latin
// letters the breakdown has nothing for (plan 363).
export function isWritten(tok) {
  if (!tok || MARK_POS.has(tok.pos)) return false
  return JAPANESE.test(tok.surface ?? '') || Boolean(tok.gloss)
}

// Whether a token is a mark -- 、 。 ！ 」 -- which stands with the word
// before it and never opens a line (the 禁則 a page keeps).
export function isMark(tok) {
  return MARK_POS.has(tok?.pos)
}

// Whether a token is a particle or an ending no point of the sentence is
// written on (plan 363): the で that opens で、行くの？, the き of 良き友.
// It is framed as a rule's words are -- it is one, with a card of its
// own rather than a lesson -- where a word takes a rule under it.
export function isLooseRule(tok) {
  return !tok?.vocab_match && RULE_POS.has(tok?.pos) && isWritten(tok)
}

// The reading printed over a token on the line: only over a word
// with a kanji in it (the rest already spells its own sound).
export function tokFurigana(tok) {
  if (!tok.reading || !HAS_KANJI.test(tok.surface ?? '')) return ''
  return tok.reading
}

// The rōmaji printed under a token on the phone's stage (plan 263): the
// word's sound in Hepburn, read off its reading where it has one and
// its surface where it spells its own (a kana word, a katakana loan).
// The particles keep the sound they are said with, not their letter
// (は wa, へ e); a mark or a word in Latin letters has no rōmaji.
const SPOKEN_PARTICLE = { は: 'wa', へ: 'e' }
const HAS_KANA = /[ぁ-ゖァ-ヺー]/
const HAS_KATAKANA = /[ァ-ヺ]/
export function tokRomaji(tok) {
  if (tok.pos === 'particle' && SPOKEN_PARTICLE[tok.surface]) return SPOKEN_PARTICLE[tok.surface]
  // A katakana word spells its own long vowels (コーヒー koohii); its
  // reading, the sound in hiragana, draws them as the row's usual vowel
  // (こうひい kouhii).
  const surface = tok.surface ?? ''
  const spelled = HAS_KATAKANA.test(surface) && !HAS_KANJI.test(surface)
  const sound = (spelled ? surface : tok.reading) || surface
  if (!HAS_KANA.test(sound)) return ''
  return kanaToRomaji(sound)
}

// The state on a line that knows the sentence's grammar (plan 160): a
// word a construction is written on, with no card of its own, is the
// construction's -- 〜てはいけません's いけ, について's つい -- and reads
// as the rule's scaffolding, not as a word the course does not teach
// (the dashed off-deck rule it wore).
export function lineState(tok, grammar) {
  if (!tok.vocab_match && (grammar ?? []).some(p => p.kind !== 'marker' && coversToken(p, tok))) return 'particle'
  return tokState(tok)
}

// What a word means, in the learner's language (plan 160): the model's
// contextual gloss where it was bought (already in that language), else
// the card's own -- its French beside its English since the analysis
// carries both (study/analysis._deck_match) -- else nothing. A pool word
// carries the same pair where the pool's French layer has its line
// (plan 215, study/analysis._pool_match), its English alone otherwise.
// A number or a name the course has no card for carries the local tier's
// own line instead (plan 266, study/analysis._number_dict and
// _NAME_GLOSS): 三十 is 30, 田中 a family name -- a row that said nothing.
export function wordGloss(tok, lang) {
  if (tok?.meaning) return tok.meaning
  const entry = tok?.vocab_match?.entry
  if (entry) return (lang !== 'en' && entry[`meaning_${lang}`]) || entry.meaning || ''
  const own = tok?.gloss
  const line = (own && ((lang !== 'en' && own[lang]) || own.en)) || ''
  return lang === 'fr' ? weld(line) : line
}
