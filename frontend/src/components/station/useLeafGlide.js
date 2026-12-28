import { useLayoutEffect, useRef } from 'react'

// ── A leaf opened slides (plan 370) ──────────────────────────────
// The Practice screen opens one leaf and closes another. Their places are
// percentages of the screen, set at once; what the eye follows is a
// transform from where each leaf stood to where it stands, so nothing is
// laid out on the way (DESIGN.md, Motion: nothing moves by top or left).
// A leaf's sheet -- its wash, its frame, its gold line -- slides and
// widens; what is written on it only slides, or its letters would stretch.
// The picture does not move: its outline follows (index.css, .byobu__picture),
// at the same pace, so the screen stays whole.
const SHEET = ':scope > :is(.byobu__wash, .byobu__frame, .byobu__line)'
const WORDS = ':scope > :not(.byobu__wash, .byobu__frame, .byobu__line, .prc-leaf__in)'
export const GLIDE = { duration: 360, easing: 'cubic-bezier(0.3, 0, 0.1, 1)' }

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** The ref of a screen whose `leaves` ([{x, w}], station/leaves) may change. */
export function useLeafGlide(leaves) {
  const ref = useRef(null)
  const was = useRef(leaves)
  useLayoutEffect(() => {
    const from = was.current
    was.current = leaves
    const screen = ref.current
    if (!screen || from.length !== leaves.length || still()) return
    const els = screen.querySelectorAll(':scope > .byobu__leaf')
    leaves.forEach((to, i) => {
      const old = from[i]
      if (!els[i] || (old.x === to.x && old.w === to.w)) return
      const shift = `translateX(${((old.x - to.x) / to.w) * 100}%)`
      for (const el of els[i].querySelectorAll(SHEET)) {
        el.animate([
          { transformOrigin: '0 0', transform: `${shift} scaleX(${old.w / to.w})` },
          { transformOrigin: '0 0', transform: 'translateX(0%) scaleX(1)' },
        ], GLIDE)
      }
      const px = ((old.x - to.x) / 100) * screen.clientWidth
      for (const el of els[i].querySelectorAll(WORDS)) {
        el.animate([{ transform: `translateX(${px}px)` }, { transform: 'none' }], GLIDE)
      }
    })
  }, [leaves])
  return ref
}
