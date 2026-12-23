import { useImperativeHandle, useRef, useState } from 'react'
import { SkinScene } from './SkinScene'

// ── 衣替え — the two styles in one picture (plan 358) ───────────
// Today's gate drawn once in each style, Dream lake laid over the
// station and drawn back to an edge: where the edge stands is what is
// shown. `at` says it -- 'station' or 'dream', the one alone, or 'both',
// half each, the station on the left -- and a change of it slides the
// edge there.
//
// `intro` plays the presentation first, once: the station draws its
// ring, a beam of light crosses the screen from the right and leaves the
// lake behind it, its disc spinning up, and the edge comes back to the
// middle, where both stand. It holds nobody: an `at` that moves on
// (a style picked) ends it. Whoever moves it calls the ref's `hold()`
// first, which pins the edge where the run has brought it, so it slides
// from there: a CSS animation taken off leaves nothing to slide from.
//
// The edge moves by transforms alone, the lake's window one way and the
// lake inside it the other, so the picture stands still while its edge
// crosses it and a phone draws every frame on its compositor.
const REDUCED = typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

// The lights the beam leaves over the lake: [x %, y %, size, when].
const SPARKS = [[74, 13, 30, 0], [24, 47, 22, 1], [60, 58, 16, 2], [14, 20, 14, 3]]

export function SkinPicture({ at, theme, intro = false, onPick = null, ref = null }) {
  const frame = useRef(null)
  useImperativeHandle(ref, () => ({
    hold() {
      if (frame.current?.dataset.at !== 'intro') return
      const parts = [...frame.current.querySelectorAll('.skn-pic__window, .skn-pic__held, .skn-pic__edge')]
      const stood = parts.map(el => getComputedStyle(el).transform)
      parts.forEach((el, i) => { el.style.transform = stood[i] })
      requestAnimationFrame(() => requestAnimationFrame(() => parts.forEach(el => { el.style.transform = '' })))
    },
  }), [])
  const [playing, setPlaying] = useState(intro && !REDUCED)
  if (playing && at !== 'both') setPlaying(false)
  // The picture is a drawing and the answers are its buttons; a finger
  // that goes for the drawing still finds the style under it.
  const pick = onPick && (e => {
    const box = e.currentTarget.getBoundingClientRect()
    const half = e.clientX - box.left < box.width / 2 ? 'station' : 'dream'
    onPick(at === 'both' ? half : at === 'dream' ? 'station' : 'dream')
  })
  return (
    <div
      ref={frame}
      className="skn-pic"
      data-at={playing ? 'intro' : at}
      aria-hidden="true"
      onClick={pick || undefined}
      onAnimationEnd={e => { if (e.animationName === 'skn-window') setPlaying(false) }}
    >
      <div className="skn-pic__side"><SkinScene skin="station" theme={theme} /></div>
      <div className="skn-pic__side skn-pic__window">
        <div className="skn-pic__held">
          <SkinScene skin="dream" theme={theme} />
          {playing && SPARKS.map(([x, y, size, i]) => (
            <svg key={i} className="skn-pic__spark" viewBox="-10 -10 20 20" style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, '--skn-i': i }}>
              <path d="M0-10C1-2 2-1 10 0 2 1 1 2 0 10-1 2-2 1-10 0-2-1-1-2 0-10Z" fill="#fff" />
            </svg>
          ))}
        </div>
      </div>
      <div className="skn-pic__edge"><span className="skn-pic__beam" /><span className="skn-pic__line" /></div>
    </div>
  )
}
