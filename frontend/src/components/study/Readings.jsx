// ── Kanji/vocab readings display ──────────────────────────
// On'yomi readings are written in katakana, kun'yomi in hiragana — a
// kanji's combined reading field mixes both, separated by '・' or ';',
// e.g. "イチ・イツ・ひと~・ひと.つ". We classify each token by its first
// actual kana character (skipping '.'/'~', which are okurigana/variant
// markers, not kana). Vocab readings don't have this on/kun distinction
// (a whole word has one register of readings, not two), so when a field
// doesn't contain both kinds, Readings just renders a plain list instead
// of forcing on'yomi/kun'yomi labels onto it.
//
// Split out of QuizComponents.jsx so DictionaryDetail.jsx (which needs
// it too) doesn't have to import QuizComponents — QuizComponents now
// imports DictionaryDetail for the Flashcard's dictionary lookup sheet,
// and that pair importing each other would be a circular dependency.
import { pickVariedReadings, isOnyomiToken, lookalikeSound } from '../../domain/readingPick'
import { kanaToRomaji } from '../../lib/romaji'
import { formatPct, topReadings } from '../../domain/readingShare'
import { useLang } from '../../LangContext'
import { InfoIcon } from '../ui/Icons'

// Exported so DictionaryScreen's card-preview truncation (shortKana)
// splits on the exact same separators instead of drifting out of
// sync with what Readings actually recognizes — kanji readings use
// '・'/';', vocab readings (packed by vocab_data.py) use '/'.
// eslint-disable-next-line react-refresh/only-export-components -- splitReadingTokens is a plain string-splitting helper shared with DictionaryScreen's shortKana truncation; it must stay a co-located export, not a component.
export function splitReadingTokens(kana) {
  return (kana || '')
    .split(/[・;/]/)
    .map(s => s.trim())
    .filter(Boolean)
}

// ── Per-kanji furigana ───────────────────────────────────────
// The backend (study/furigana.py) already splits a term's flat
// reading into one slice per kanji — rendaku/gemination/on-kun-script
// aware, which the client-side anchor-only split this used to do here
// never could (a kana-free compound like 大学 has no kana anchor to
// split on at all, but the backend's per-kanji reading data still
// divides it だい|がく). This just renders whatever list of
// {text, reading?} parts it was handed; nothing here computes an
// alignment anymore.
// `hit` names one character whose part also carries `hitClassName`:
// the dictionary's word rows pick out the kanji they are examples of,
// so the reading each word demonstrates is the thing the eye lands on.
//
// Where the character has no part of its own -- the aligner kept one
// reading over the whole run, as it does for 今朝 read けさ, where no
// slice of the reading is 今's -- the character is picked out inside
// the run's base and its reading is not: the reading belongs to the
// word, and dressing it in the entry's ink would claim it for 今.
export function FuriganaParts({ parts, className, hit, hitClassName }) {
  if (!parts?.length) return null
  const marks = Boolean(hit && hitClassName)
  return parts.map((part, i) => {
    const own = marks && part.text === hit
    const cls = [className, own ? hitClassName : null].filter(Boolean).join(' ') || undefined
    const base = marks && !own && part.text.includes(hit)
      ? pickOut(part.text, hit, hitClassName)
      : part.text
    return part.reading
      ? <ruby key={i} className={cls}>{base}<rt>{part.reading}</rt></ruby>
      : <span key={i} className={cls}>{base}</span>
  })
}

// `text` with every `hit` in it wrapped in `className`.
function pickOut(text, hit, className) {
  return text.split(hit).flatMap((piece, i) => (
    i === 0 ? [piece] : [<span key={i} className={className}>{hit}</span>, piece]
  ))
}

// The whole word, rendered at prompt size with its furigana on top.
// Two callers want exactly this box and were each building it inline:
// vocab's indice_3 hint, and word_reading's own reveal (where the
// reading is not a hint at all but the answer being shown).
// `answer` tints the ruby with the success colour so a revealed reading
// reads as the answer rather than as decoration over the prompt.
export function FuriganaWord({ parts, size = 72, answer = false }) {
  if (!parts?.length) return null
  // How many characters share the line -- the same --len CharDisplay
  // sets, for the same reason: `size` is a CEILING, and a word too
  // long for the card divides the card's width by its count rather
  // than wrapping (こんにちは under its romaji broke after four
  // characters on a 390px phone, plan 098). Spread, not .length: a
  // surrogate pair is one character on screen.
  const len = parts.reduce((n, part) => n + [...(part.text ?? '')].length, 0) || 1
  // Two boxes, not one. The outer is the specimen's band -- exactly the
  // box .char-display occupies at the same rung -- and the inner is the
  // ruby line, centred on it and out of the flow, so the reading's
  // leading rides ABOVE the word instead of adding to the band. The
  // word is then in the same place whether its reading is on or off,
  // which is the whole point: the furigana hint is a line appearing
  // over the word, not a second thing pushing the word, the "tap to
  // reveal" under it and the card's own height down (see .furigana-word
  // in index.css for the numbers that motivated it).
  return (
    <div
      className={`furigana-word${answer ? ' furigana-word--answer' : ''}`}
      style={{ '--furigana-size': `${size}px`, '--len': len }}
      lang="ja"
    >
      <div className="furigana-word__line">
        <FuriganaParts parts={parts} />
      </div>
    </div>
  )
}

// The custom properties a reading block is sized and inked by: the one
// place they are written (ReadingGroup and ReadingShares both set them).
function readingVars(size, color, isLarge) {
  return {
    '--reading-size': `${size}px`,
    '--reading-index-size': `${Math.max(size - 5, 10)}px`,
    '--reading-color': color,
    '--reading-font': isLarge ? 'var(--font-jp)' : 'inherit',
  }
}

// A reading, and where it is the twin of the kanji it belongs to (二's ニ,
// plan 338), its romaji beside it: "ニ ni" says it is a letter and not
// the glyph over again. No other reading is touched. `kanji` is the card's
// character; without it (a word's reading) the text stands as it is.
export function ReadingText({ reading, kanji }) {
  const twin = lookalikeSound(kanji, reading)
  if (!twin) return reading
  return (
    <>
      {reading}
      <span className="reading-romaji" lang="ja-Latn">{kanaToRomaji(twin)}</span>
    </>
  )
}

// A register's name over its readings. With `onExplain` (the study
// card's, plan 276) the name is a door onto the sheet that says what
// the two readings are; its tap is its own and never turns the card
// it sits on.
function GroupLabel({ label, center, onExplain }) {
  return (
    <div className={`reading-group__label${center ? ' reading-group__label--center' : ''}`}>
      {onExplain ? (
        <button type="button" className="reading-group__door" aria-haspopup="dialog"
                onClick={e => { e.stopPropagation(); onExplain() }}>
          {label}
          <InfoIcon size={14} />
        </button>
      ) : label}
    </div>
  )
}

export function ReadingGroup({ label, readings, size = 18, color = 'var(--text-primary)', center = false, isLarge = false, limit, moreLabel, onExplain, kanji }) {
  if (!readings.length) return null
  // The study card passes a limit; the dictionary passes none and gets
  // the lot. See domain/readingPick for why the few are chosen by stem
  // rather than sliced off the front.
  const shown = pickVariedReadings(readings, limit)
  const hidden = readings.length - shown.length
  const style = readingVars(size, color, isLarge)
  return (
    <div className="reading-group" style={style}>
      {label && <GroupLabel label={label} center={center} onExplain={onExplain} />}
      <div className={`reading-group__list${center ? ' reading-group__list--center' : ''}`}>
        {shown.map((r, i) => (
          <span key={i} className="reading-group__item">
            {shown.length > 1 && (
              <span className="reading-group__item-index">{i + 1}.</span>
            )}
            <span className="reading-group__item-text"><ReadingText reading={r} kanji={kanji} /></span>
          </span>
        ))}
        {/* Never truncate in silence: the count says the list is
            partial and where the rest of it lives. */}
        {hidden > 0 && (
          <span className="reading-group__more" title={moreLabel?.(hidden)}>+{hidden}</span>
        )}
      </div>
    </div>
  )
}

// Renders a kana reading field elegantly: on'yomi/kun'yomi split for a
// kanji's mixed readings, or a plain (numbered if there's more than one)
// list for a single-register reading like vocab. Returns null if empty.
export function Readings({ kana, onLabel, kunLabel, size = 18, color, center = false, isLarge = false, limit, moreLabel, onExplain, kanji }) {
  const tokens = splitReadingTokens(kana)
  if (!tokens.length) return null

  const on  = tokens.filter(isOnyomiToken)
  const kun = tokens.filter(t => !isOnyomiToken(t))

  if (on.length && kun.length) {
    return (
      <div>
        <ReadingGroup label={onLabel}  readings={on}  size={size} color={color} center={center} isLarge={isLarge} limit={limit} moreLabel={moreLabel} onExplain={onExplain} kanji={kanji} />
        <ReadingGroup label={kunLabel} readings={kun} size={size} color={color} center={center} isLarge={isLarge} limit={limit} moreLabel={moreLabel} onExplain={onExplain} kanji={kanji} />
      </div>
    )
  }

  return <ReadingGroup readings={tokens} size={size} color={color} center={center} isLarge={isLarge} limit={limit} moreLabel={moreLabel} kanji={kanji} />
}

// ── 割合 on the study card (plan 177) ─────────────────────────────
// The few readings the course uses most (domain/readingShare's
// topReadings), each with the share of the course's words that use it
// under it, in place of the numbered list: the ranking and the number
// say the same thing. The card's two registers stay, each with its own
// readings, and the readings the card leaves out are counted as "+N".
// Returns null where the kanji has no word in the course, so the caller
// keeps the list it had.
export function ReadingShares({ kana, shares, onLabel, kunLabel, size = 25, isLarge = false, moreLabel, onExplain, kanji }) {
  const { lang } = useLang()
  const { top, more } = topReadings(splitReadingTokens(kana), shares)
  if (!top.length) return null
  const groups = [
    [onLabel, top.filter(r => isOnyomiToken(r.reading))],
    [kunLabel, top.filter(r => !isOnyomiToken(r.reading))],
  ].filter(([, list]) => list.length > 0)
  return (
    <div className="reading-shares" style={readingVars(size, undefined, isLarge)}>
      {groups.map(([label, list]) => (
        <div key={label} className="reading-group">
          <GroupLabel label={label} center onExplain={onExplain} />
          <div className="reading-group__list reading-group__list--center">
            {list.map(r => (
              <span key={r.reading} className={`reading-share reading-share--${r.tier}`}>
                <span className="reading-share__text"><ReadingText reading={r.reading} kanji={kanji} /></span>
                <span className="reading-share__pct">{formatPct(r.pct, lang)}<small>%</small></span>
              </span>
            ))}
          </div>
        </div>
      ))}
      {more > 0 && (
        <span className="reading-group__more" title={moreLabel?.(more)}>+{more}</span>
      )}
    </div>
  )
}
