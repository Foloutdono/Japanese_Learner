import { useLang } from '../../LangContext'
import { stationFor } from '../../config/stations'
import { linePattern } from '../../config/tabs'
import { shutProps, useDoors } from '../../hooks/useDoors'

// ── 駅名標 — a line as its own station plate (plan 094) ──────────
// The Learn and Practice gates hang one plate per section: the roundel
// with the line's code, the name in the learner's language, whatever
// the section has to say at its trailing edge (a due count), and the
// line's pigment as the 4px stripe along the bottom — the stroke every
// station plate in the app carries. Between the head and the stripe,
// a FOOT: what a real 駅名標 prints under the name, the stop behind
// you and the stop ahead -- on a practice platform, the learner's
// grade between what they did there and how much of it was right.
// On a phone both gates fold their plates now (plans 290, 291): the
// foot became the line under the name (`meta`), and only the desk's
// lines and the basics' plate there still draw one.
//
// It replaced the wall map (plan 071): four tracks of five labels
// each, at the same weight, on a phone whose width gave a label 60px.
// The plate says one stop name where the map said five, and the whole
// line is implied by it; the distance along the line stays on the
// profile's ledger, which already prints it.
//
// Chosen from five directions drawn side by side (plates, platforms,
// the map upright, the ledger, the next train); the owner took the
// plate, without the reading and the caption the mockup gave it: the
// interface speaks the learner's language, and a plate that prints
// かな over Kana over KANA names one thing three times.
//
// The head is the button — the whole plate reads as one, but the foot
// may hold buttons of its own (the Learn line's legs), and a button
// cannot hold a button. `fill` is how much of the stripe is painted
// raw: the leg being ridden, 0..1, and 1 for a plate with no track
// behind it.
//
// A `body` (plan 165, the Practice gate on the desk) is drawn INSIDE
// the head, under the name, where a plate has nothing in it to press
// but the plate itself: the platform's exercise, which is a picture of
// the door rather than a door of its own. The head then grows to the
// whole plate, and `describedBy` names the element in the body that
// says what the platform does, so the button's name stays the name.
// (The painted platforms of plans 225 and 244 stood in the plates'
// place for a while; plan 254 hung the plates again.)
//
// `popup` (plan 290, the phone's Practice gate) says the head opens a
// sheet rather than a station: its aria-haspopup, so a screen reader
// hears a dialog coming and not a page.
//
// `door` is where the plate leads, when it is not its section's own path:
// with no connection a plate whose door needs one is dimmed as a line off
// the learner's route is, and its head says why (plan 374).

export function Plate({ section, aside = null, meta = null, foot = null, body = null, describedBy, fill = 1, onClick, className = '', guide, popup, door = section.path }) {
  const code = stationFor(section.path).code
  const shut = useDoors()(door)
  return (
    <div className={`plate ${className}${shut ? ' plate--off' : ''}`.trim()} style={{ '--line-color': section.color, '--line-pattern': linePattern(section.path) }} data-guide={guide}>
      <button type="button" className="plate__head" aria-describedby={describedBy} aria-haspopup={shut ? undefined : popup} {...shutProps(shut, onClick)}>
        <span className="pf-line__roundel plate__roundel" aria-hidden="true">{code}</span>
        <span className="plate__names">
          <span className="plate__title">{section.title}</span>
          {meta && <span className="plate__meta">{meta}</span>}
        </span>
        {aside && <span className="plate__aside">{aside}</span>}
        {body && <span className="plate__body">{body}</span>}
      </button>
      {foot}
      <span className="plate__stripe" aria-hidden="true">
        <i style={{ width: `${Math.round(Math.min(1, Math.max(0, fill)) * 100)}%` }} />
      </span>
    </div>
  )
}

/** The due count, in the state's ink: an edge and a numeral, never a fill. */
export function DueChip({ due }) {
  const { t } = useLang()
  if (!due) return null
  return (
    <span className="plate__due">
      {due}<span className="plate__due__unit">{t.dueUnit}</span>
    </span>
  )
}
