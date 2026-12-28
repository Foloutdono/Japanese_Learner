import { useLang } from '../../LangContext'
import { curveOf, pointsOf, reachOf, rowsOf } from '../../domain/shadowing'

// ── A sentence's melody (plan 372) ──────────────────────────────────
// Tsuji's is a wide band in the line's pigment, a height a sound; the
// learner's a thin line in the text's ink over it, a dot on every sound
// that was read; their first try, once there is a better one, dotted. The
// kana stand under the band, each under its own height, which is what makes
// a wrong place one they can find.
//
// A picture: the figure beside it is what a screen reader is told. The
// drawing stretches to its place (`preserveAspectRatio="none"`, its strokes
// do not), so nothing here measures the screen: a unit across is a sound.
const HEIGHT = 100

function Row({ melody, row, reach, me, was, kana }) {
  const curve = heights => curveOf(pointsOf(heights, row, reach), HEIGHT)
  const count = row.to - row.from
  return (
    <span className="spk-mel__row" style={{ '--spk-n': count }}>
      <svg className="spk-mel__draw" viewBox={`0 0 ${count} ${HEIGHT}`} preserveAspectRatio="none">
        <path className="spk-mel__tsuji" d={curve(melody.pitch)} />
        {was && <path className="spk-mel__was" d={curve(was)} />}
        {me && (
          <g className="spk-mel__own">
            <path className="spk-mel__me" d={curve(me)} />
            {/* A dot is a line of no length with round ends: a circle would
                be stretched with the drawing. */}
            <path className="spk-mel__dots" d={pointsOf(me, row, reach).map(([x, y]) => `M${x} ${+(y * HEIGHT).toFixed(2)}h0`).join('')} />
          </g>
        )}
      </svg>
      {kana && (
        <span className="spk-mel__kana" lang="ja">
          {melody.sounds.slice(row.from, row.to).map((sound, i) => (
            <i key={i} className={sound.length > 1 ? 'is-two' : undefined}>{sound}</i>
          ))}
        </span>
      )}
    </span>
  )
}

/**
 * melody   the line's own (backend/study/melody.payload)
 * me, was  heights per sound on the same scale: this try's, the first one's
 * small    a row of a list: one row whatever its length, no kana, no dots
 */
export function Melody({ melody, me = null, was = null, small = false }) {
  const rows = small ? [{ from: 0, to: melody.sounds.length }] : rowsOf(melody)
  const reach = reachOf(melody)
  return (
    <span
      className={`spk-mel${small ? ' spk-mel--small' : ''}${rows.length > 1 ? ' spk-mel--two' : ''}`}
      style={{ '--spk-most': Math.max(...rows.map(r => r.to - r.from)) }}
      aria-hidden="true"
    >
      {rows.map(row => <Row key={row.from} melody={melody} row={row} reach={reach} me={me} was={was} kana={!small} />)}
    </span>
  )
}

/** Which is which. */
export function MelodyKey({ was = false }) {
  const { t } = useLang()
  return (
    <span className="spk-key" aria-hidden="true">
      <span><i className="spk-key__tsuji" />Tsuji</span>
      {was && <span><i className="spk-key__was" />{t.shadowFirst}</span>}
      <span><i className="spk-key__me" />{t.speakingYou}</span>
    </span>
  )
}
