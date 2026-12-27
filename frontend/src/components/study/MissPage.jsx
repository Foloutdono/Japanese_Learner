import { useLang } from '../../LangContext'
import { playClick } from '../../lib/audio'
import { Sheet } from '../chrome/Sheet'
import { CardRows } from './CardStrip'
import { formatGlossLine } from './gloss'

// ── 難所 — the page after a miss (plan 367) ─────────────────────────
// The owner's pick B of the canvas "Tsuji — stuck cards": a card missed
// four times or more, missed again, opens this once that day before the
// run goes on: the word, its reading and its meaning, its sentence and
// the kanji it is written with (a word of one kanji: its sentence alone;
// a kanji: its words). The rows are the strip's (CardRows), doors and
// voice included. It says nothing of the misses: no count, no heading.
// Shut any way -- Continue, a push down, Escape, the scrim -- the run
// goes on. When it opens is hooks/useMissPage's.

export function MissPage({ card, help, session, onClose }) {
  const { t } = useLang()
  const word = card.kanji || card.kana
  const isWord = card.card_id.startsWith('vocab_')
  const meaning = formatGlossLine(card.meaning)
  return (
    <Sheet
      open onClose={onClose} className="miss-page" label={`${word} · ${meaning}`}
      initialFocus='[data-action="miss-continue"]'
    >
      <div className="miss-page__head">
        <span lang="ja" className="miss-page__word">{word}</span>
        <span className="miss-page__of">
          {isWord && card.kanji && <span lang="ja" className="miss-page__kana">{card.kana}</span>}
          <strong className="miss-page__meaning">{meaning}</strong>
        </span>
      </div>
      <CardRows card={card} extras={help} fields={new Set(Object.keys(help))} revealed session={session} onSheet />
      <button
        type="button" className="btn-depart btn-depart--sheet" data-action="miss-continue"
        onClick={() => { playClick(); onClose() }}
      >
        <span className="btn-depart__jp">{t.finContinue}</span>
      </button>
    </Sheet>
  )
}
