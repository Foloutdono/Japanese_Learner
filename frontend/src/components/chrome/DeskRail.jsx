import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useLang } from '../../LangContext'
import { getDeskGates, getDeskPlaces, deskPlaceFor, deskGateFor, dueBadge } from '../../config/tabs'
import { useTodaySummary } from '../../stores/today'
import { mainLeft } from '../../domain/lanes'
import { playClick } from '../../lib/audio'
import { GateIcon } from './GateIcon'
import { MailIcon } from '../ui/Icons'
import { openMailbox, useMailboxOpen, mailCount } from '../../stores/mailbox'
import { useProfileSummary } from '../../stores/profileSummary'
import { countUse } from '../../lib/screenTrail'
import { DeskPass } from './DeskPass'
import { DeskMast } from './DeskMast'
import { dialogOpen } from '../../lib/dialogOpen'
import { askGuide, guideAsked, guideHeld } from '../../stores/guide'
import { GUIDES } from '../guide/guides'
import { groundFor } from '../../skin/station'
import { shutProps, useDoors } from '../../hooks/useDoors'

// ── 机 — the rail: the desk's chrome (plans 113, 370) ──────────────
// At 1100px and up (hooks/useDesk.js) the Shell draws this instead of
// the HUD and the tab bar, down the left edge. Plan 370 (the owner's pick
// A of the canvas "Tsuji: the computer version, redrawn") took its wall
// away: 96px of pictograms over their words, straight on the page's own
// ground, where it was a 256px column of sumi with every station in it.
// From the top:
//
//   the mark       辻;
//   the gates      the same five as the tab bar, in the rail's own order
//                  (config/tabs' DESK_TAB_IDS, Today first), and the
//                  duels' after Practice (plan 279), each a pictogram AND
//                  its word: the phone captions only the lit gate because
//                  five words do not fit in 390px (DESIGN.md, "A gate is a
//                  pictogram");
//   the places     past a hairline, the analyser, the library, the
//                  statistics and the settings (plan 269): screens of
//                  their own on the desk. Their paths are behind gates (the
//                  phone's routes), and while one is lit the gate it stands
//                  behind is not: on the desk the place is where you are.
//                  A window too short for their words stands them two by two
//                  as pictograms (index.css, the 机 section);
//   the aids       the mailbox (plan 347) and Help, two round keys;
//   the foot       the learner's pass (DeskPass, plan 127): the HUD's
//                  three instruments, reading the HUD's stores, opening its
//                  doors and carrying its guide anchors.
//
// The sections behind a gate stood under it here as stations on a drawn
// line; they are links beside the page's own name now (Bar.jsx), where the
// eye is.
//
// The gates' <nav> keeps the tab bar's label and its guide anchor
// (`tabbar`), so the Today guide's last stop finds the navigation on
// either chrome. A run leaves this chrome exactly as it leaves the
// phone's: the StageFrame draws neither.
//
// "/" is the dictionary's search from anywhere the rail is (plan 114):
// the dictionary screen already answers it on its own page, and the
// rail carries it there from every other one, asking the field for
// focus on arrival. Never while typing, never under a dialog, and never
// on a run — a run has no rail, so a slash cannot walk out of one.
//
// Help is the lit gate's guide (components/guide), played again on demand
// whatever its stamp says. On the gate's own screen it opens there; from a
// station behind the gate it walks to the gate first, where the stops
// are, and opens once that screen is ready (hooks/useGuide). "?" is the
// same button from the keyboard, under the "/" key's guards. An ask the
// learner walked away from before it could open is dropped.

// The lit gate is said by its ink, its gold and its rule, not by a glyph
// that grows.
const GLYPH = 22

// Help's ?, as Space Grotesk Bold draws it (its outline, cropped to its
// ink): a shape stands in the middle of its roundel at any zoom, where a
// letter's baseline is snapped to the pixel grid and stood a pixel high.
const HELP_Q = 'M175 484V460Q175 409 195.5 376Q216 343 262 321L279 313Q324 292 348 268Q372 244 372 204Q372 175 357.5 154.5Q343 134 317 123Q291 112 256 112Q220 112 191.5 124Q163 136 146.5 160Q130 184 130 220V242H0V222Q0 153 34 103Q68 53 126 26.5Q184 0 256 0Q327 0 382.5 26Q438 52 470 98Q502 144 502 204Q502 264 480 302.5Q458 341 424.5 364.5Q391 388 356 405L339 413Q321 421 314 432.5Q307 444 307 466V484ZM245 728Q205 728 177.5 701.5Q150 675 150 633Q150 591 177.5 564.5Q205 538 245 538Q286 538 313 564.5Q340 591 340 633Q340 675 313 701.5Q286 728 245 728Z'

export function DeskRail() {
  const { t } = useLang()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  // A place (plan 269) lights itself, and the gate behind its path
  // stays dark: on the desk the analyser is not a station of 辞書. The
  // duels' gate (plan 279) does the same to the pass's.
  const place = deskPlaceFor(pathname, t)
  const active = place ? null : deskGateFor(pathname)
  const due = mainLeft(useTodaySummary().data)
  const tabs = getDeskGates(t)
  const places = getDeskPlaces(t)
  const doors = useDoors()
  const activeLabel = tabs.find(tab => tab.id === active)?.label ?? ''

  const guided = Boolean(active && GUIDES[active])

  function help() {
    if (!guided || guideHeld()) return
    playClick()
    if (pathname !== `/${active}`) navigate(`/${active}`)
    askGuide(active)
  }

  useEffect(() => {
    const asked = guideAsked()
    if (asked && pathname !== `/${asked}`) askGuide(null)
  }, [pathname])

  useEffect(() => {
    function onKey(e) {
      if ((e.key !== '/' && e.key !== '?') || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      const el = e.target
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName) || el?.isContentEditable) return
      if (dialogOpen()) return
      if (e.key === '?') {
        if (!guided) return
        e.preventDefault()
        help()
        return
      }
      if (pathname === '/dictionary') return
      e.preventDefault()
      // A page whose head holds the search prints the key on it.
      const field = document.querySelector('.desk-find input')
      if (field) {
        field.focus()
        return
      }
      navigate('/dictionary', { state: { focusSearch: true } })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    // Over a print the rail stands on a veil of the page's own ground; on
    // the room it stands on nothing.
    <header className={`desk-rail desk-rail--${groundFor(pathname)}`}>
      <DeskMast />

      <nav className="desk-rail__gates" aria-label={t.tabBarLabel} data-guide="tabbar">
        <ul className="desk-rail__list">
          {tabs.map(tab => {
            const on = tab.id === active
            const badge = tab.id === 'today' && due > 0
            return (
              <li key={tab.id} className="desk-rail__item">
                <Link
                  to={tab.path}
                  data-tab={tab.id}
                  className={`desk-gate${on ? ' desk-gate--on' : ''}`}
                  // The gate is the page when you stand on it; behind it,
                  // it is where the page is.
                  aria-current={on ? (pathname === tab.path ? 'page' : 'true') : undefined}
                  aria-label={badge ? `${tab.label} — ${t.todayDue(due)}` : undefined}
                  aria-keyshortcuts={tab.id === 'dictionary' ? '/' : undefined}
                  onClick={() => playClick()}
                >
                  <span className="desk-gate__ico">
                    <GateIcon id={tab.id} size={GLYPH} />
                    {badge && <span className="desk-gate__due" aria-hidden="true">{dueBadge(due)}</span>}
                  </span>
                  <span className="desk-gate__label">{tab.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
        <hr className="desk-rail__rule" />
        <ul className="desk-rail__list desk-rail__places" aria-label={t.deskPlacesLabel}>
          {places.map(p => {
            const on = p.id === place?.id
            return (
              <li key={p.id} className="desk-rail__item desk-rail__place">
                <Link
                  to={p.path}
                  data-place={p.id}
                  data-guide={p.guide}
                  className={`desk-gate${on ? ' desk-gate--on' : ''}`}
                  aria-current={on ? 'page' : undefined}
                  // The word, again, for the pointer: a short window draws
                  // the places as pictograms alone.
                  title={p.title}
                  aria-label={p.title}
                  {...shutProps(doors(p.path), () => playClick())}
                >
                  <span className="desk-gate__ico"><GateIcon id={p.id} size={GLYPH} /></span>
                  <span className="desk-gate__label">{p.title}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="desk-rail__foot">
        <div className="desk-rail__aids">
          <DeskMail />
          {/* A place (plan 269) has no gate's guide to play. */}
          {guided && (
            <button
              type="button"
              className="desk-aid"
              data-action="guide"
              aria-label={`${t.guideHelp} — ${t.guideHelpTour(activeLabel)}`}
              title={t.guideHelpTour(activeLabel)}
              aria-keyshortcuts="?"
              onClick={help}
            >
              <svg className="desk-aid__q" viewBox="0 0 502 728" aria-hidden="true" focusable="false"><path d={HELP_Q} fill="currentColor" /></svg>
            </button>
          )}
        </div>
        <DeskPass />
      </div>
    </header>
  )
}

// 郵便受け — the mailbox (plan 347): the row the pass's sheet has on a
// phone (plan 361), one that opens the mailbox rather than a page, its
// count on its corner as Today's is.
function DeskMail() {
  const { t } = useLang()
  const summary = useProfileSummary()
  const open = useMailboxOpen()
  const n = summary?.mailboxUnread ?? 0
  return (
    <button
      type="button"
      className={`desk-aid desk-aid--mail${open ? ' desk-aid--on' : ''}`}
      title={t.mbxTitle}
      aria-label={n > 0 ? `${t.mbxTitle} — ${t.mbxUnread(n)}` : t.mbxTitle}
      aria-expanded={open}
      onClick={() => { playClick(); countUse('mailbox', 'open'); openMailbox() }}
    >
      <MailIcon size={18} />
      {n > 0 && <span className="desk-gate__due" aria-hidden="true">{mailCount(n)}</span>}
    </button>
  )
}
