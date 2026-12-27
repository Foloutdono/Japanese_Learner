import { useLocation } from 'react-router-dom'
import { useSkin } from '../../stores/skin'
import { viewFor, viewStyle } from '../../skin/station'

// ── 名所 — the view a gate stands on (plan 368) ─────────────────
// The owner's pick A of the canvas "Tsuji — the station, remastered": the
// print Today stands on goes on behind the rest of the app. A gate has its
// own place in it, in the season; by night in the dark theme, by day in the
// light one, so what lies on it is read in its own light. It never moves,
// and on a stage only its sky is left, washed (index.css, .view).
//
// Nothing on Today, which draws the print of the hour itself, and nothing in
// Dream lake, whose ground is its own (DreamFlow).
export function StationView() {
  const { pathname } = useLocation()
  const skin = useSkin()
  const view = viewFor(pathname)
  if (skin === 'dream' || !view) return null
  return (
    <div className="view" style={viewStyle(view, new Date())} aria-hidden="true">
      {/* Keyed: a view comes in over the sky, it is not swapped under it. */}
      <span key={view} className="view__print" />
    </div>
  )
}
