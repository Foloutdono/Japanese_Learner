// ── Where a grammar point sits on the sentence (plan 095) ───────
// The local tier ships every hit with `segments`, the [start, end]
// pieces of the sentence it is written on (study/analysis's
// _grammar_entries): one piece for a point written in one piece, one
// per part for から〜まで, whose start..end reaches over a clause it
// does not own. A screen lights the pieces, never the stretch between
// them. A point from a caller that predates the pieces (a video
// session stored before them) falls back to its span, and one with no
// offsets at all lights nothing.
//
// Lit at the TOKEN: the line is drawn token by token with the reading
// over each, and a piece that begins inside an inflecting word (〜くて
// inside 大きく) lights the word it grew out of, which is the word a
// learner would point at.
//
// A module of its own, like rows.js: a component file exports
// components only (react-refresh), and three composers read this.
export function spansOf(point) {
  if (Array.isArray(point?.segments) && point.segments.length) return point.segments
  if (typeof point?.start === 'number' && typeof point?.end === 'number') return [[point.start, point.end]]
  return []
}

export function coversToken(point, token) {
  if (typeof token?.start !== 'number' || typeof token?.end !== 'number') return false
  return spansOf(point).some(([s, e]) => s < token.end && token.start < e)
}

// The verb's own endings (plan 160): the polite and the plain forms,
// present and past, affirmative and negative. Each is a point with a
// card, and the words list still tags its word with them (作ります is 作る
// + ます, rows.js), but since plan 324 they are numbered like any other
// point: a learner is given every key a sentence is read by, however
// close to its word, so ない and た are framed and carded too.
const ENDINGS = new Set(['〜ます／〜ません', '〜ました／〜ませんでした', 'た形 〜た', 'ない形 〜ない'])
export function isEnding(point) {
  return ENDINGS.has(point?.pattern)
}

// Every point the sentence reads by -- the particles' markers (を, で,
// は), the constructions and the verb's endings -- in the order they
// stand in the sentence, so the cards read as the line does, left to
// right (plan 134, owner-directed; the practice breakdown's too since
// plan 160; the endings' too since plan 324, the owner's call). One
// list for GrammarPoints, the line's frames (SentenceLine,
// SubtitleLine) and the card in focus. The name is from when each wore
// a number, on its card and on its words; plan 325 took the numbers off.
//
// A point written inside another is one of its parts (plan 364): 行った
// んだけど is one thing said, and four cards for four of its letters read
// as four. The whole keeps its place in the list and carries them in
// `parts`, each still a point with its lesson -- on its card, under it --
// and the line frames the whole.
export function numberedPointsOf(analysis) {
  return nestPoints([...(analysis?.grammar ?? [])]
    .sort((a, b) => (a.start ?? 0) - (b.start ?? 0)))
}

const widthOf = point => spansOf(point).reduce((n, [s, e]) => n + e - s, 0)

// Whether every piece of `part` lies in one piece of `whole`, which is
// written on more than it. Two points on the very same letters are two
// readings of them, neither a part of the other.
function holds(whole, part) {
  const pieces = spansOf(part)
  return pieces.length > 0 && widthOf(whole) > widthOf(part)
    && pieces.every(([s, e]) => spansOf(whole).some(([a, b]) => a <= s && e <= b))
}

// The points no other holds, in the order given, each whole with its
// `parts`: the points written in it, its own direct ones -- what is in a
// part of it is that part's.
export function nestPoints(points) {
  const parentOf = part => points
    .filter(p => p !== part && holds(p, part))
    .sort((a, b) => widthOf(a) - widthOf(b))[0] ?? null
  const parents = points.map(parentOf)
  const grown = (point) => {
    const parts = points.filter((_, i) => parents[i] === point).map(grown)
    return parts.length ? { ...point, parts } : point
  }
  return points.filter((_, i) => parents[i] === null).map(grown)
}

// The point of `id` among these, or the whole that holds it: which card
// of the list a lesson opened from the line belongs to.
export function pointIndexOf(points, id) {
  const has = p => p.raw_id === id || (p.parts ?? []).some(has)
  return points.findIndex(has)
}

// One point twice in a sentence (〜し、〜し) is two chips and two
// lights, so the key is the occurrence, not the card.
export function pointKey(point) {
  return point ? `${point.raw_id}_${point.start}` : null
}

// ── The line, cut into what stands together (plan 363) ─────────
// What a line is drawn from, on the subtitle, the lyrics and the
// breakdown alike: units that never part over two lines. A unit is a
// word, or the run of words one point is written on -- framed -- or a
// particle no point is written on, framed on its own (`loose`, tokens.js's
// isLooseRule). A closing mark stands with what comes before it and an
// opening bracket with what comes after (the 禁則 a page keeps): 鏡の中の
// あんたが、 left its 、 alone on a line of its own. A blank goes with the
// word before it. Every token is in exactly one unit, in the line's
// order, by its index: [{lead, run, tail, framed}].
const OPENS = /^[「『（(【〔［[〈《“‘｢]+$/u
export function lineUnits(tokens, points, { isMark, loose }) {
  const owner = tokens.map(w => points.findIndex(p => coversToken(p, w)))
  const out = []
  let lead = []
  for (let i = 0; i < tokens.length;) {
    if (owner[i] === -1 && isMark(tokens[i])) {
      const last = out[out.length - 1]
      if (last && !lead.length && !OPENS.test(tokens[i].surface ?? '')) last.tail.push(i)
      else lead.push(i)
      i += 1
      continue
    }
    let j = i
    while (owner[i] !== -1 && j + 1 < tokens.length && owner[j + 1] === owner[i]) j += 1
    const run = []
    for (let k = i; k <= j; k += 1) run.push(k)
    out.push({ lead, run, tail: [], framed: owner[i] !== -1 || Boolean(loose?.(tokens[i])) })
    lead = []
    i = j + 1
  }
  if (lead.length) out.push({ lead: [], run: lead, tail: [], framed: false })
  return out
}
