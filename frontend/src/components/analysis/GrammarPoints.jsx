import { useLang } from '../../LangContext'
import { grammarGloss } from './grammarGloss'
import { numberedPointsOf, pointKey } from './grammarSpans'
import { partsOf } from './rows'

// ── The rules a sentence is built with (plans 095, 134, 160, 325) ──
// One card per point the sentence reads by (numberedPointsOf: the
// particles' markers, the constructions and the verb's endings, in the
// sentence's order), the owner's G2 of the analyser and, since plan
// 160, the practice breakdown's too. A card wore a number, the one on
// its words in the line, until plan 325: it finds its words by lighting
// them now. Its pattern and level on
// one line, what it does (the catalogue's gloss, in the learner's
// language) under them, then the words it is made of as chips, read as
// words (partsOf: 話し + て + は + いけません, the word it attaches to
// unlit), and, once an explanation was bought, the model's line on what
// the rule is doing in THIS sentence.
//
// A card is a door to the point's sheet through `onOpen`, and lights
// the words the point is written on through `lit`/`onLight`, exactly
// as a token row does. The whole card is that door (plan 096): the
// <button> is the card. Nothing prints for a sentence with no point.
//
// A point that holds others (plan 364: んだけど holds the ん that
// explains, its だ and its けど) keeps them in its own box, under what it
// says itself: a row each, the pattern and its line, each its own door.
// The learner reads the whole once, and the pieces only if they want to.
export function GrammarPoints({ analysis, t, lit = null, onLight, onOpen }) {
  const lang = useLang()?.lang
  const points = numberedPointsOf(analysis)
  if (!points.length) return null
  return (
    <div className="bkd-points">
      {points.map(g => {
        const key = pointKey(g)
        const gloss = grammarGloss(g, lang)
        const parts = partsOf(g, analysis)
        const note = typeof g.note === 'string' ? g.note.trim() : ''
        const light = onLight ? {
          onMouseEnter: () => onLight(g),
          onMouseLeave: () => onLight(null),
          onFocus: () => onLight(g),
          onBlur: () => onLight(null),
        } : {}
        // A span throughout, not a div: the card is a <button> when it
        // opens something, and a button holds phrasing content only.
        const body = (
          <>
            <span className="bkd-point__head">
              <span className="bkd-point__pattern" lang="ja">{g.pattern}</span>
              {g.level && <span className="anl-words__lvl bkd-point__lvl">{g.level}</span>}
            </span>
            {gloss && <span className="bkd-point__gloss">{gloss}</span>}
            {/* The parts, only where there are parts: a rule of one
                word (〜すぎる on すぎ) is its own name. */}
            {parts.length > 1 && (
              <span className="bkd-point__parts" lang="ja">
                {parts.map((part, k) => (
                  <span key={k} className="bkd-point__partwrap">
                    {k > 0 && <span className="bkd-point__plus" aria-hidden="true">+</span>}
                    <span className={`anl-part${part.in ? ' anl-part--in' : ''}`}>{part.surface}</span>
                  </span>
                ))}
              </span>
            )}
            {note && <span className="bkd-point__note">{note}</span>}
          </>
        )
        const cls = `bkd-point${lit && lit === key ? ' bkd-point--lit' : ''}`
        const boxed = card => (g.parts?.length ? (
          <div key={key} className="bkd-set">
            {card}
            <Made parts={g.parts} label={t.glMadeOf} {...{ t, lang, lit, onLight, onOpen }} />
          </div>
        ) : card)
        if (!onOpen) return boxed(<div key={key} className={cls} {...light}>{body}</div>)
        // Everything on the card, in the label: the button's contents
        // are replaced by it, and the gloss, the parts and the bought
        // line were all read as plain text before the card became the
        // control.
        const label = [
          `${t.openDictionary}: ${g.pattern}`,
          gloss, parts.length > 1 ? parts.map(part => part.surface).join(' + ') : '', note, g.level,
        ].filter(Boolean).join(' — ')
        return boxed(
          <button
            key={key}
            type="button"
            className={`${cls} bkd-point--door`}
            onClick={() => onOpen(g)}
            aria-label={label}
            title={t.openDictionary}
            {...light}
          >
            {body}
          </button>,
        )
      })}
    </div>
  )
}

// The points a whole is written with, under it: one row each.
function Made({ parts, label, t, lang, lit, onLight, onOpen }) {
  return (
    <div className="bkd-made" role="group" aria-label={label}>
      <span className="cap bkd-made__cap">{label}</span>
      {parts.map(p => {
        const key = pointKey(p)
        const gloss = grammarGloss(p, lang)
        const light = onLight ? {
          onMouseEnter: () => onLight(p),
          onMouseLeave: () => onLight(null),
          onFocus: () => onLight(p),
          onBlur: () => onLight(null),
        } : {}
        const cls = `bkd-made__row${lit && lit === key ? ' bkd-made__row--lit' : ''}`
        const body = (
          <>
            <span className="bkd-made__pattern" lang="ja">{p.pattern}</span>
            {gloss && <span className="bkd-made__gloss">{gloss}</span>}
          </>
        )
        if (!onOpen) return <div key={key} className={cls} {...light}>{body}</div>
        return (
          <button key={key} type="button" className={`${cls} bkd-made__row--door`} onClick={() => onOpen(p)}
            aria-label={[`${t.openDictionary}: ${p.pattern}`, gloss].filter(Boolean).join(' — ')} title={t.openDictionary} {...light}>
            {body}
          </button>
        )
      })}
    </div>
  )
}
