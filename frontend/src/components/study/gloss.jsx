// ── Glosses ────────────────────────────────────────────────
// A "meaning" reaching the UI is really a list of synonymous glosses
// packed into one string, and the app's two decks disagree about how:
// kanji_deck.json separates them with "; " ("soil; earth; ground;
// Turkey"), vocab_deck.json with "," — and in ~2600 of its ~8400
// entries with no space at all ("to appear,to leave"), which is what
// made a run of glosses read as one mangled phrase. Everything here
// exists so that difference never reaches the screen: the parts are
// split apart and re-rendered, so the data's own punctuation is never
// displayed.
//
// Split into its own module (rather than living in DictionaryDetail,
// where it started) for the same reason Readings.jsx was: the quiz
// components need it too, and pulling a whole detail-panel component
// in for a pure text helper is backwards.

// JMdict part-of-speech / usage codes that leak into some deck glosses
// as a leading "(n)" or "(v5r,vi)" group. The dictionary's senses list
// already renders these properly as tag chips (see TagChip), so inside
// a gloss they're duplicated noise. Matched against an explicit list
// rather than a "short lowercase word" shape test, because the same
// decks also open glosses with real prose in parentheses — "(the)",
// "(not)", "(humble)", "(respectful)", "(fr:)" — which has to survive.
const GLOSS_TAG_CODES = new Set([
  'n', 'pn', 'n-suf', 'n-pref', 'num', 'ctr', 'pref', 'suf', 'prt', 'conj',
  'cop', 'exp', 'int', 'adv', 'adv-to', 'aux', 'aux-v', 'aux-adj',
  'adj-i', 'adj-ix', 'adj-na', 'adj-no', 'adj-t', 'adj-f',
  'v1', 'v1-s', 'v5aru', 'v5b', 'v5g', 'v5k', 'v5k-s', 'v5m', 'v5n',
  'v5r', 'v5r-i', 'v5s', 'v5t', 'v5u', 'v5u-s', 'v5uru',
  'vk', 'vn', 'vr', 'vs', 'vs-c', 'vs-i', 'vs-s', 'vz', 'vt', 'vi',
  'uk', 'abbr', 'col', 'hon', 'hum', 'pol', 'arch', 'obs', 'dated',
  'rare', 'on-mim', 'id', 'proverb', 'derog', 'sl', 'ateji', 'gikun',
  'ik', 'io', 'iK', 'oK', 'ok', 'rK', 'sK',
])

// Splits on `sep`, but only where it sits outside parentheses — a
// gloss can legitimately contain the separator inside a qualifier
// ("to take (seat, position)", "band (e.g. conduction, valence)"), and
// a plain .split() would shatter those into fragments.
function splitOutsideParens(text, sep) {
  const parts = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (ch === '(') depth++
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if (ch === sep && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

function cleanGloss(gloss) {
  let out = gloss.trim()
  // "(1) to serve" -> "to serve": some deck entries number their own
  // glosses inline, which is redundant once they're rendered as a list.
  out = out.replace(/^\(\d+\)\s*/, '')
  const lead = out.match(/^\(([^)]*)\)\s*/)
  if (lead) {
    const tokens = lead[1].split(',').map(s => s.trim())
    if (tokens.length > 0 && tokens.every(tk => GLOSS_TAG_CODES.has(tk))) {
      out = out.slice(lead[0].length)
    }
  }
  return out.trim()
}

// Only the FIRST gloss is ever re-cased, and only its first character.
// A definition should open with a capital, but normalising the rest
// would be wrong in both directions: lowercasing turns the genuine
// proper nouns this data carries ("Turkey", "Japan", "Miss", "Asie")
// into different words, and capitalising every item makes a verb list
// read as "To appear · To leave".
function capitalizeFirst(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

// One raw meaning string -> its individual glosses, untouched.
// Semicolons win when present (the kanji convention); otherwise commas
// separate (the vocab convention). Never both: no entry in either deck
// mixes the two as separators, so whichever is in use is unambiguous.
// eslint-disable-next-line react-refresh/only-export-components -- splitGlosses is the base string-parsing helper other exports in this file build on; not a component.
export function splitGlosses(meaning) {
  if (!meaning) return []
  const sep = meaning.includes(';') ? ';' : ','
  return splitOutsideParens(meaning, sep).map(cleanGloss).filter(Boolean)
}

// The glosses with the leading one sentence-cased — the array form,
// for callers that lay the parts out themselves rather than taking a
// ready-made line (MeaningDisplay's big primary + muted rest).
// eslint-disable-next-line react-refresh/only-export-components -- glossParts is a data helper used by QuizComponents.jsx and this file's own firstGloss/formatGlossLine; not a component.
export function glossParts(meaning) {
  const parts = splitGlosses(meaning)
  return parts.length > 0 ? [capitalizeFirst(parts[0]), ...parts.slice(1)] : parts
}

// The single most representative gloss, for places with room for only
// one line — a dictionary result card, a vocab-example row.
// eslint-disable-next-line react-refresh/only-export-components -- firstGloss is a string helper used by DictionaryDetail.jsx/DictionaryScreen.jsx for single-line summaries; not a component.
export function firstGloss(meaning) {
  return glossParts(meaning)[0] ?? ''
}

// The whole list as one normalised plain string. For contexts that need
// a real string rather than elements — an MCQ answer row, a stroke
// reference's subtitle — where GlossList's markup can't go.
// eslint-disable-next-line react-refresh/only-export-components -- formatGlossLine is a plain-string formatter used by CardPrompt.jsx and several screens (GrammarScreen, KanjiScreen, StudyScreen, VocabScreen, TodayScreen); not a component.
export function formatGlossLine(meaning) {
  return glossParts(meaning).join(' · ')
}

// The glosses a small place holds: whole ones, in the deck's order (it
// leads with the commonest), as many as stand in `room` characters with
// the middots between them, and never fewer than the first.
// eslint-disable-next-line react-refresh/only-export-components -- glossesWithin is a data helper GlossList builds on; not a component.
export function glossesWithin(parts, room) {
  let used = parts[0]?.length ?? 0
  let kept = 1
  while (kept < parts.length && used + parts[kept].length + 3 <= room) {
    used += parts[kept].length + 3
    kept += 1
  }
  return parts.slice(0, kept)
}

// What a choice says of its meaning while it is asked: the whole glosses
// that stand on two lines of a phone. A kanji carries up to a dozen, and
// four choices of five lines each ran past the row and past the screen.
const CHOICE_ROOM = 56

/** A question's meanings, each cut to what a choice has room for, in the
 *  order given. Two that would then read alike keep on until they part:
 *  a choice has to be told from the others by what it says. */
// eslint-disable-next-line react-refresh/only-export-components -- shortGlosses is a data helper MCQGrid builds on; not a component.
export function shortGlosses(meanings, room = CHOICE_ROOM) {
  const parts = meanings.map(glossParts)
  const kept = parts.map(p => glossesWithin(p, room).length)
  const lines = () => parts.map((p, i) => p.slice(0, kept[i]).join(' · '))
  for (;;) {
    const now = lines()
    const alike = parts.flatMap((p, i) => (
      kept[i] < p.length && now.some((line, j) => j !== i && line === now[i]) ? [i] : []))
    if (!alike.length) return now
    for (const i of alike) kept[i] += 1
  }
}

// ── Senses that say the same thing ─────────────────────────
// JMdict files a word under several senses, and two of them can carry
// an identical gloss list and differ only by a frequency or usage tag:
// 毎月 arrives as "every month · each month · monthly" twice over,
// once tagged `common` and once `top 3k`. Printed as they come, the
// dictionary's own definition block repeats itself word for word under
// two numerals, which reads as two meanings and is one (plan 089).
//
// So senses whose glosses match — compared on the SPLIT list, folded
// for case and spacing, because the same list can arrive punctuated
// two ways — fold into the first of them, with the tags unioned and
// the sense numbers kept. The numbers are kept because the example
// sentences are nested by `sense_number`: a merged sense has to show
// the sentences of every sense it absorbed, or the fold would hide
// them.
//
// Order is preserved and nothing is dropped: a sense with a gloss list
// of its own always survives, whatever its tags.
// eslint-disable-next-line react-refresh/only-export-components -- mergeSenses is a data helper used by DictionaryDetail.jsx; not a component.
export function mergeSenses(senses) {
  const byGloss = new Map()
  const out = []
  for (const sense of senses ?? []) {
    const key = splitGlosses(sense.glossary)
      .map(g => g.toLowerCase().replace(/\s+/g, ' ').trim())
      .join('|')
    const seen = key && byGloss.get(key)
    if (!seen) {
      const merged = { ...sense, numbers: [sense.number], tags: [...(sense.tags ?? [])] }
      out.push(merged)
      if (key) byGloss.set(key, merged)
      continue
    }
    seen.numbers.push(sense.number)
    // Union by code: "common" and "top 3k" are both worth keeping, and
    // the same code arriving twice is not.
    for (const tag of sense.tags ?? []) {
      if (!seen.tags.some(t => t.code === tag.code)) seen.tags.push(tag)
    }
  }
  return out
}

// A full gloss list as elements, with a dimmed middot between them
// instead of whatever punctuation the deck happened to use — so a
// kanji's "; " list and a vocab word's "," list are indistinguishable
// on screen. `room`, where the place is small: glossesWithin's.
export function GlossList({ meaning, room = Infinity }) {
  const parts = glossesWithin(glossParts(meaning), room)
  if (parts.length === 0) return null
  return (
    <>
      {parts.map((gloss, i) => (
        <span key={i} className="gloss__item">
          {i > 0 && <span className="gloss__sep" aria-hidden="true">·</span>}
          {gloss}
        </span>
      ))}
    </>
  )
}
