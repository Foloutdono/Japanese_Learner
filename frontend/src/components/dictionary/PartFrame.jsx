import { useLang } from '../../LangContext'
import { useDesk } from '../../hooks/useDesk'
import { speakJapanese } from '../../lib/audio'
import { FuriganaParts } from '../study/Readings'
import { firstGloss } from '../study/gloss'
import { vocabLookup } from '../analysis/lookup'
import { wordGloss } from '../analysis/tokens'
import { ExampleSentence } from './ExampleSentence'
import { ChevronIcon, CloseIcon, SpeakerIcon } from '../ui/Icons'

// ── A part of a line no card explains, on a plate (plan 362) ──────
// Every part of a sentence has a card (the owner's rule). A word the
// course or the dictionary holds opens its entry and a rule its lesson;
// what is left is what a line is really spoken with -- あんた, え, the の
// that closes 良さそうじゃの, a name, a number, the west's や -- and the
// breakdown says what each does where it stands (the token's `gloss`,
// study/particle_glosses.py). That line is this card: the dictionary's
// own plate, the part over what it is, the sentence with the part picked
// out in it, and its doors: its kanji, and for a verb in kana that two
// cards are spelled as (つけて) each of those cards, since the line decides
// and the tokenizer cannot (the token's `maybe`). Nothing is fetched: the card is
// the token in hand (analysis/lookup.js's partLookup).
//
// The kind of word stands where an entry prints its level: the tokenizer
// always knows it, so a part the app has no line for yet still says that
// much, and says that the rest is missing.
const KINDS = {
  particle: 'partParticle', auxiliary: 'partEnding', copula: 'partEnding',
  interjection: 'partInterjection', filler: 'partInterjection',
  pronoun: 'partPronoun', conjunction: 'partConjunction', adverb: 'partAdverb',
  prefix: 'partPrefix', suffix: 'partSuffix', verb: 'partVerb', adjective: 'partAdjective',
}

// A particle's sound is its letter's, and an ending is no word to say.
const SILENT = new Set(['particle', 'auxiliary', 'copula'])

function lineSegments({ line, start, end }) {
  if (!line || typeof start !== 'number' || typeof end !== 'number' || (!start && end >= line.length)) return null
  return [
    { text: line.slice(0, start) },
    { text: line.slice(start, end), highlight: true },
    { text: line.slice(end) },
  ].filter(seg => seg.text)
}

// One door of the card: what it opens, over its first sense.
function PartDoor({ term, kana, gloss, onOpen }) {
  return (
    <button type="button" className="dict-word" onClick={onOpen}>
      <span className="dict-word__head">
        <span className="dict-word__jp" lang="ja"><FuriganaParts parts={[{ text: term, reading: kana }]} /></span>
      </span>
      <span className="dict-word__gloss">{firstGloss(gloss)}</span>
      <ChevronIcon direction="right" size={16} className="dict-word__chev" />
    </button>
  )
}

export function PartFrame({ part, band = false, onBack, onClose, onKanji, onLookup }) {
  const { t, lang, contentMaps } = useLang()
  const desk = useDesk()
  const gloss = wordGloss(part, lang)
  const segments = lineSegments(part)
  const size = [...part.surface].length <= 1 ? 'glyph' : [...part.surface].length <= 6 ? 'word' : 'long'
  const plate = (
    <header className="dict-plate">
      <div className="dict-plate__row">
        <div className="dict-plate__marks">
          {onBack && (
            <button type="button" onClick={onBack} className="dict-plate__btn dict-plate__back" title={t.back} aria-label={t.back}>
              <ChevronIcon direction="left" size={16} />
            </button>
          )}
          <span className="dict-plate__level">{t[KINDS[part.pos]] ?? t.partWord}</span>
        </div>
        <div className="dict-plate__actions">
          {!SILENT.has(part.pos) && (
            // The learner's own text, not the course's: the device says
            // it first (plan 358).
            <button
              type="button"
              onClick={() => speakJapanese(part.reading || part.surface, { written: part.surface, own: true })}
              className="dict-plate__btn"
              title={t.listen}
              aria-label={t.listen}
            >
              <SpeakerIcon size={18} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="dict-plate__btn"
              title={desk ? `${t.close} (${t.keyEscape})` : t.close}
              aria-label={t.close}
              aria-keyshortcuts={desk ? 'Escape' : undefined}
            >
              <CloseIcon />
            </button>
          )}
        </div>
      </div>
      <div className="dict-plate__stack">
        <h2 className={`dict-plate__word dict-plate__word--${size}`} lang="ja">
          <FuriganaParts parts={part.furigana ?? [{ text: part.surface }]} />
        </h2>
        <div className={`dict-plate__caption${gloss ? '' : ' dict-plate__caption--absent'}`}>{gloss || t.partUnexplained}</div>
      </div>
      <div className="dict-plate__stripe" aria-hidden="true" />
    </header>
  )
  return (
    <article className={`dict-entry${band ? ' dict-entry--band' : ''}`} aria-label={part.surface}>
      {band ? <div className="dict-entry__top">{plate}</div> : plate}
      <div className="dict-entry__body">
        {segments && (
          <section className="dict-block" aria-label={t.partInLine}>
            <div className="dict-examples">
              <ExampleSentence ex={{ jp: part.line, segments }} />
            </div>
          </section>
        )}
        {part.maybe?.length > 0 && (
          <section className="dict-block" aria-label={t.partMaybe}>
            <div className="dict-words">
              {part.maybe.map(match => {
                const lookup = vocabLookup({ vocab_match: match })
                return (
                  <PartDoor
                    key={match.raw_id}
                    term={lookup.term}
                    kana={lookup.kana === lookup.term ? undefined : lookup.kana}
                    gloss={wordGloss({ vocab_match: match }, lang)}
                    onOpen={() => onLookup(lookup)}
                  />
                )
              })}
            </div>
          </section>
        )}
        {part.kanji?.length > 0 && (
          <section className="dict-block" aria-label={t.composingKanji}>
            <div className="dict-words">
              {part.kanji.map(match => (
                <PartDoor
                  key={match.kanji}
                  term={match.kanji}
                  gloss={contentMaps?.kanji?.[match.kanji] ?? match.entry?.meaning}
                  onOpen={() => onKanji(match.kanji)}
                />
              ))}
            </div>
          </section>
        )}
        {onClose && (
          <button type="button" onClick={onClose} className="btn-secondary dict-entry__close">
            {t.close}
          </button>
        )}
      </div>
    </article>
  )
}
