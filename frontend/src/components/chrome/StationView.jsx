import { useLocation } from 'react-router-dom'
import { useSkin } from '../../stores/skin'
import { useDesk } from '../../hooks/useDesk'
import { groundFor, viewFor, viewStyle } from '../../skin/station'

// ── 名所 — the view a gate stands on (plan 369) ─────────────────
// The owner's pick A of the canvas "Tsuji — the station, remastered": the
// print Today stands on goes on behind the rest of the app. A gate has its
// own place in it, in the season; by night in the dark theme, by day in the
// light one, so what lies on it is read in its own light. It never moves,
// and on a stage only its sky is left, washed (index.css, .view).
//
// Nothing on Today, which draws the print of the hour itself, and nothing in
// Dream lake, whose ground is its own (DreamFlow).
//
// On the desk (plan 370) the print is whole behind Today and the learner's
// own page alone. The gates that draw it inside a folding screen stand in a
// plain room, and a page of panels has it as a band behind its name
// (groundFor); on a stage it is the sky, as everywhere.
export function StationView() {
  const { pathname } = useLocation()
  const skin = useSkin()
  const desk = useDesk()
  const view = viewFor(pathname)
  if (skin === 'dream' || !view) return null
  const ground = desk ? groundFor(pathname) : 'print'
  const style = viewStyle(view, new Date())
  return (
    <>
      <div className={ground === 'print' ? 'view' : `view view--${ground}`} style={style} aria-hidden="true">
        {/* Keyed: a view comes in over the sky, it is not swapped under it. */}
        <span key={view} className="view__print" />
      </div>
      {ground === 'band' && <div className="view-band" style={style} aria-hidden="true"><span key={view} className="view__print" /></div>}
    </>
  )
}
