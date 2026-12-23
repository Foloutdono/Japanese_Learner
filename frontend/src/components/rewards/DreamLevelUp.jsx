import { ChromeNumber } from '../ui/ChromeNumber'
import { StruckMark } from '../offers/StruckMark'

// ── 夢 — a level gained, in Dream lake (plan 358) ───────────────────
// The canvas's "Level up": the card tilted in a burst of light over the
// lake's ribbons, the level on it in chrome. It is the station's scene
// with other scenery, on the same clock: its foot charges with light
// where the road 辶 filled (`levelup-fill`), and the ring that opens
// (`levelup-ring`) is where the new figure lands, so both sounds hang on
// the animations they always did (XpToast, onStart).
// `docked` is the desk's, in a run's column: the card alone.

// The sparkles round it: x and y from the middle in the stage's own unit
// (--lu-u, a 195th of its width), half a size in px, an ink.
const STARS = [
  [58, 63, 5, 'p'], [51, 114, 7, 'w'], [19, 86, 5, 'l'], [-1, 124, 12, 'a'], [-23, 137, 7, 'a'], [-48, 116, 12, 'a'], [-67, 95, 5, 'a'],
  [-69, 62, 9, 'w'], [-74, -52, 9, 'a'], [-71, -71, 12, 'w'], [-65, -109, 5, 'w'], [-30, -111, 7, 'p'], [-6, -149, 7, 'p'], [18, -90, 12, 'l'],
  [45, -132, 9, 'w'], [59, -89, 5, 'w'], [74, -54, 9, 'w'], [89, -38, 9, 'p'], [79, -21, 7, 'w'],
]
const RAYS = Array.from({ length: 33 }, (_, i) => {
  const at = deg => `${(Math.cos((deg * Math.PI) / 180) * 1000).toFixed(0)} ${(Math.sin((deg * Math.PI) / 180) * 1000).toFixed(0)}`
  const a = (i * 360) / 33
  return { d: `M0 0L${at(a)}L${at(a + 5.5)}Z`, strong: i % 2 === 1 }
})

export function DreamLevelUp({ level, name, docked }) {
  return (
    <>
      {!docked && (
        <span className="levelup__sky" aria-hidden="true">
          <i className="levelup__halo" />
          <svg className="levelup__rays" viewBox="-1000 -1000 2000 2000">
            {RAYS.map(r => <path key={r.d} className={r.strong ? 'levelup__ray levelup__ray--strong' : 'levelup__ray'} d={r.d} />)}
          </svg>
        </span>
      )}
      <div className="levelup__stage">
        <span className="levelup__rings" aria-hidden="true"><i className="levelup__ring" /><i className="levelup__hoop" /><i className="levelup__halo-ring" /></span>
        <div className="levelup__shake">
          <div className="levelup__plate">
            <span className="levelup__num">
              <b className="levelup__was" aria-hidden="true"><ChromeNumber n={level - 1} /></b>
              <b className="levelup__now" aria-hidden="true"><ChromeNumber n={level} /></b>
            </span>
            <span className="levelup__foot">
              <i className="levelup__charge" aria-hidden="true" />
              <b className="levelup__name">{name}</b>
              <StruckMark className="levelup__mark" />
            </span>
          </div>
        </div>
        <span className="levelup__stars" aria-hidden="true">
          {STARS.map(([x, y, s, ink], i) => (
            <i key={i} className={`levelup__star levelup__star--${ink}`} style={{ '--x': x, '--y': y, '--s': s, '--beat': `${(i * 37) % 11}` }} />
          ))}
        </span>
      </div>
    </>
  )
}
