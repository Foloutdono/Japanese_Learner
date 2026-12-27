// ── 辞書 — what the reference pages say (plan 365) ─────────────────
// Read from the content itself: the grammar catalogue, the decks, their
// glosses in each language, KanjiVG's strokes. What only the server's
// Python knows (furigana, a kanji's facts, the exam's format) is in
// bank.json, which backend/scripts/reference_bank.py writes.
import { readFileSync } from 'node:fs'
import { KANJI_MIN_USES, KANJI_PAGE_LEVELS, LANGS, LEVELS } from './config.mjs'

const backend = path => new URL(`../../backend/${path}`, import.meta.url)
const json = url => JSON.parse(readFileSync(url, 'utf8'))
const own = name => json(new URL(name, import.meta.url))

const KANJI = /[\u4e00-\u9fff\u3400-\u4dbf]/

/** The text a marked string prints (reference_bank.plain). */
export const plain = marked => marked.replace(/\{([^|}]+)\|[^}]*\}/g, '$1').replace(/[<>]/g, '')

/** A deck card's meaning in `lang`: the server's own lookup
 *  (translations.get_meaning): the card's line, the written form's, else
 *  the card's English. */
function meaningOf(card, lang, glosses) {
  if (lang === 'en') return card.meaning
  const map = glosses[lang]
  return map[`${card.kanji}::${card.kana}`] || map[card.kanji || card.kana] || card.meaning
}

function readWords() {
  const deck = json(backend('datas/vocab/vocab_deck.json'))
  const glosses = Object.fromEntries(LANGS.filter(l => l !== 'en').map(l => [l, json(backend(`datas/vocab/vocab_${l}.json`))]))
  const rank = new Map(json(backend('datas/vocab/vocab_frequency.json')).map((key, k) => [key, k]))
  const at = w => rank.get(`${w.kanji}::${w.kana}`) ?? Infinity
  return Object.fromEntries(LEVELS.map(level => [level, deck[level]
    .map(w => ({
      level, written: w.kanji || w.kana, kana: w.kana, rank: at(w),
      readings: w.kana.split('/').map(r => r.trim()).filter(Boolean),
      meaning: Object.fromEntries(LANGS.map(lang => [lang, meaningOf(w, lang, glosses)])),
    }))
    // The most used first, as the app deals them.
    .sort((a, b) => a.rank - b.rank)]))
}

/** A character's strokes in their order, and where each one's number
 *  stands, from the KanjiVG file the app serves. */
function strokesOf(code) {
  const svg = readFileSync(backend(`kanjivg/${code}.svg`), 'utf8')
  return {
    paths: [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map(m => m[1]),
    numbers: [...svg.matchAll(/<text transform="matrix\(1 0 0 1 ([\d.-]+) ([\d.-]+)\)">/g)].map(m => [Number(m[1]), Number(m[2])]),
  }
}

let read = null

/** Everything the pages are written from, read once a process. */
export function content() {
  if (read) return read
  const bank = own('bank.json')
  const names = own('points.json')

  const points = LEVELS.flatMap(level => json(backend(`content/grammar/${level}.json`)).map(entry => {
    const ruby = bank.points[entry.pattern]
    const name = names[entry.pattern]
    if (!ruby || !name || ruby.e.length !== entry.examples.length) {
      throw new Error(`${entry.pattern}: not in the reference's bank. Run python -m scripts.reference_bank, in backend/.`)
    }
    return { ...entry, ...name, level, ruby, examples: entry.examples.map((ex, k) => ({ ...ex, ruby: ruby.e[k] })) }
  }))
  const byPattern = new Map(points.map(p => [p.pattern, p]))
  // A group's parts name it back (plan 364): "Se combine en".
  for (const point of points) point.wholes = points.filter(p => p.parts?.includes(point.pattern))
  for (const level of LEVELS) {
    const row = points.filter(p => p.level === level)
    row.forEach((p, k) => { p.before = row[k - 1] ?? null; p.after = row[k + 1] ?? null })
  }

  const words = readWords()
  const everyWord = LEVELS.flatMap(level => words[level])

  // Each kanji with the words it writes and the sentences that write it.
  const kanji = Object.entries(bank.kanji).map(([char, facts]) => ({ char, ...facts, words: [], sentences: [] }))
  const byChar = new Map(kanji.map(k => [k.char, k]))
  for (const word of everyWord) for (const c of new Set(word.written)) byChar.get(c)?.words.push(word)
  for (const point of points) {
    for (const ex of point.examples) {
      for (const c of new Set(ex.jp)) if (KANJI.test(c)) byChar.get(c)?.sentences.push({ ...ex, point })
    }
  }
  const pages = kanji.filter(k => KANJI_PAGE_LEVELS.includes(k.level)
    && k.words.length && k.sentences.length && k.words.length + k.sentences.length >= KANJI_MIN_USES)
  pages.forEach((k, i) => { k.page = true; k.before = pages[i - 1] ?? null; k.after = pages[i + 1] ?? null })

  read = {
    points, byPattern, words, kanji, byChar, kanjiPages: pages, exam: bank.exam, kana: bank.kana,
    strokes: strokesOf,
    kanjiOf: level => kanji.filter(k => k.level === level),
    pointsOf: level => points.filter(p => p.level === level),
  }
  return read
}
