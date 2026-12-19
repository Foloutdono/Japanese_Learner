// ── 練習帳's well (plan 353) ─────────────────────────────────────────
// What the drill's plate and its page in the practice sheet show of the
// run: a kanji's row of cells on paper, the first two holding the glyph
// faint (the traced cells), the next ones written, the rest waiting.
// Decorative, as every platform's specimen is: the plate's name and its
// departures say the rest.

const GLYPH = '練'
const CELLS = 8
const TRACED = 2
const WRITTEN = 5

export function DrillSpecimen({ compact = false }) {
  return (
    <span className={`drl-spec${compact ? ' drl-spec--compact' : ''}`} aria-hidden="true" lang="ja">
      {Array.from({ length: CELLS }, (_, i) => (
        <span key={i} className={`drl-spec__cell${i < TRACED ? ' is-traced' : i < WRITTEN ? ' is-written' : ''}`}>
          {i < WRITTEN ? GLYPH : null}
        </span>
      ))}
    </span>
  )
}
