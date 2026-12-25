// ── What a breakdown's door opens (plan 096) ──────────────────
// A word in a breakdown -- the ruby line, one of the rows, the
// analyser's own card -- opens the DICTIONARY entry for it: the same
// plate the catalogue opens, the same one a quiz card opens
// (DictionaryLookupSheet).
//
// It used to open WordDetail, a sheet that printed the deck row's two
// or three fields ("kanji 六 / kana ろく / meaning six") over the
// card's SRS record and stopped there: no readings, no examples, no
// kanji the word is built from, no ★, and no door onward. The
// dictionary plate carries all of that AND the same record, so the
// sheet it replaces has nothing left that is only its own. The
// question a learner is asking when they tap a word in a sentence is
// the question the dictionary answers.
//
// A lookup is what the sheet is opened on:
//   {category: 'vocab',   term, kana}  -- a word, disambiguated by its
//                                         reading (routes/dictionary's
//                                         `kana` parameter)
//   {category: 'kanji',   term}        -- one character
//   {category: 'grammar', id, use}     -- a rule, by its card id, and the
//                                         use it has on the line where it
//                                         has several (plan 362)
//   {category: 'sentence', term, tr}   -- an entry's example sentence,
//                                         broken down (plan 214,
//                                         dictionary/SentenceFrame)
//   {category: 'part',    term, part}  -- a part of the line no card and
//                                         no rule explains, by the line
//                                         the breakdown wrote for it
//                                         (plan 362, dictionary/PartFrame)
// `lookupKey` is the React key the sheet is mounted under: a new entry
// starts a new ‹ stack rather than pushing onto the last one's.
//
// A module of its own rather than an export of a component file:
// react-refresh wants components-only there, and five screens read
// this.

import { coversToken, spansOf } from './grammarSpans'
import { isWritten } from './tokens'

// The deck entry is matched on the LEMMA (study/card_lookup's
// resolve_lemma), so its own kanji/kana are what the dictionary is
// asked for -- not the token's inflected surface, which 出ました would
// send to a word that does not exist. A kana-only entry has no kanji
// half and is looked up by its reading.
export function vocabLookup(word) {
  const entry = word?.vocab_match?.entry
  if (!entry) return null
  const term = entry.kanji || entry.kana || word.surface
  if (!term) return null
  return { category: 'vocab', term, kana: entry.kana || undefined }
}

// A kanji chip on a token card (TokenCard): one character,
// which needs no second key -- a kanji entry is unique on it.
export function kanjiLookup(match) {
  if (!match?.kanji) return null
  return { category: 'kanji', term: match.kanji }
}

// A grammar point, from a chip, a row or a marker: by its card id,
// never by its pattern (a pattern embeds ／ and 〜 -- see
// routes/dictionary's note on why the id travels as a query
// parameter).
export function grammarLookup(point) {
  if (!point?.raw_id) return null
  // A lesson of several uses, opened from a line, says the one it has
  // there (`use`, plan 362): って that quotes, or that hands on a rumour.
  return point.use
    ? { category: 'grammar', id: point.raw_id, use: point.use }
    : { category: 'grammar', id: point.raw_id }
}

// The point a practice card's tag names (plan 213): by the card id the
// sentence was served with, else by its pattern among the points the
// breakdown found -- a sentence fetched before the id rode along.
export function pointLookup(id, pattern, analysis) {
  if (id) return { category: 'grammar', id }
  if (!pattern) return null
  return grammarLookup((analysis?.grammar ?? []).find(g => g.pattern === pattern))
}

// Whether a door opens in the desk's column (BreakdownSide → SideLookup,
// plan 115) rather than as the sheet: on the desk, with a breakdown
// standing there to open it in -- the sentence on the stage once it is
// graded. A door
// on the practice card (plan 213) is pressed before the grade too, when
// the column is sealed, and the sheet opens it there as on a phone.
export function docksInColumn(desk, graded, analysis) {
  return Boolean(desk && graded && analysis)
}

export function lookupKey(lookup) {
  if (!lookup) return null
  const parts = [lookup.category, lookup.id ?? '', lookup.term ?? '', lookup.kana ?? '']
  // The same letters in two places of a line, or on two lines, are two
  // cards: の "'s" and の that explains.
  if (lookup.part) parts.push(lookup.part.start ?? '', lookup.part.line ?? '')
  if (lookup.use) parts.push(lookup.use.en ?? '')
  return parts.join(':')
}

// ── A part of a line with no card of its own (plan 362) ────────
// あんた, え, the の that closes 良さそうじゃの, a name, a number: the
// breakdown says what each is (`gloss`, study/particle_glosses.py) and
// that line was read nowhere but a row of the words list. It opens a
// card of its own now, made of the token itself: nothing is fetched.
// `line` is the sentence it stands in, for the card to show it there. A
// mark, or a word in Latin letters the breakdown says nothing of, is no
// part of the Japanese and opens nothing.
export function partLookup(token, analysis) {
  if (!isWritten(token)) return null
  const { surface, reading, pos, gloss, meaning, furigana, maybe, kanji_matches: kanji, start, end } = token
  return {
    category: 'part',
    term: surface,
    kana: reading && reading !== surface ? reading : undefined,
    part: { surface, reading, pos, gloss, meaning, furigana, maybe: maybe ?? [], kanji: kanji ?? [], start, end, line: analysis?.text ?? '' },
  }
}

// What a word of a breakdown opens: its entry, else -- where the
// breakdown wrote a line for it -- its own card. What the practice
// runs' rows and lines open; a rule's words are their numbered card's.
export function wordLookup(token, analysis) {
  return vocabLookup(token) ?? (token?.gloss ? partLookup(token, analysis) : null)
}

// The rule a part of the line belongs to: the particle's own marker
// before a construction, then the tightest one written on it -- the そう
// of 良さそう is 〜そうだ, whatever else reaches over it.
export function pointOn(token, points) {
  const over = (points ?? []).filter(p => p?.raw_id && coversToken(p, token))
  const width = p => spansOf(p).reduce((n, [s, e]) => n + e - s, 0)
  return over.sort((a, b) => (b.kind === 'marker') - (a.kind === 'marker') || width(a) - width(b))[0] ?? null
}

// What ANY part of a line opens when it is pressed (plan 362, the
// owner's rule: every part of a sentence lights, and has a card that
// explains it): its entry, the rule it is written in, the line the
// breakdown wrote for it, its one kanji -- and, where the app has
// nothing to say of it yet, its own card saying so.
export function lineLookup(token, analysis) {
  if (!token) return null
  return vocabLookup(token)
    ?? grammarLookup(pointOn(token, analysis?.grammar))
    ?? wordLookup(token, analysis)
    ?? tokenLookup(token)
    ?? partLookup(token, analysis)
}

// ── 机 — the entry the analyser's dock follows (plan 115) ──
// On the desk the analyser's second column is the dictionary, open on
// the token the stage is showing: ←/→ walk the sentence and the entry
// walks with it. A word opens as it would from a tap; a token that is
// no deck word but is one kanji opens that kanji; anything else — a
// particle a rule is written on, punctuation — has no entry of its own
// here (lineLookup knows the line's rules).
export function tokenLookup(token) {
  if (!token) return null
  const word = wordLookup(token)
  if (word) return word
  const kanji = token.kanji_matches ?? []
  return kanji.length === 1 ? kanjiLookup(kanji[0]) : null
}
