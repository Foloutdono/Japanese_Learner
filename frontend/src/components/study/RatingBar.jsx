import { useContext, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLang } from '../../LangContext'
import { playCorrect, playWrong } from '../../lib/audio'
import { ratingButtons } from '../../domain/ratingScales'
import { useRatingScale } from '../../stores/ratingScale'
import { useDesk } from '../../hooks/useDesk'
import { dialogOpen } from '../../lib/dialogOpen'
import { dueFigure, dueText } from '../../domain/forecast'
import { RunCardContext, RunFootContext, RunPanelsContext } from './runPanels'
import { CheckIcon } from '../ui/Icons'
import { HintKeys } from './HintKeys'

// Keys 1-N map to the bar's buttons. On an AZERTY keyboard the
// unshifted number row types &é"' rather than 1234, so those are
// accepted too — same physical top-row keys, either layout. Key 6 is
// '-' on a French PC keyboard and '§' on a French Mac (plan 123).
const AZERTY_INDEX = { '&': 0, 'é': 1, '"': 2, "'": 3, '(': 4, '-': 5, '§': 5 }

// 正解 (plan 180): the passes -- Correct, and Perfect on the six -- are
// filled in their verdict's ink. Correct is the answer pressed most, so
// it is the biggest target and the one thing on the bar in colour. Gold
// stays the action's metal (plan 174): a pass is lit in its own ink.
// Since plan 203 (券売機) every verdict is a key of the same make, a miss
// dark with its lamp in its ink, a pass moulded in it.
const isKey = q => q >= 4

/**
 * `scale` overrides the learner's own choice — tests pass it, and the
 * specimen. Everything else takes the setting, the test ride included
 * (plan 098): the first bar a learner rates on is the one they will
 * keep.
 *
 * `specimen` (plan 139) draws the bar and nothing more: Settings'
 * Notation page offers the three scales as the bar each one is, so the
 * choice is made by looking at the instrument rather than at a list of
 * its words. Its tiles are not buttons (it sits inside the radio that
 * picks it), it hears no key and it is hidden from a screen reader,
 * the radio naming the words instead.
 */
// How long the pressed key stays down after the rating is taken.
// The bar goes idle the instant a rating lands (see each screen's
// setShowRating(false)), and .rating-bar--idle now fades rather than
// vanishes, so the key the learner just pressed is still on screen,
// down its foot with its lamp lit, while the card underneath moves on
// — the acknowledgement is the key, not a toast. Matched to the idle
// fade in index.css.
const PRESSED_MS = 420

export default function RatingBar({ onRate, active, scale, guide, specimen = false, hints = null }) {
  const { t } = useLang()
  const preferred = useRatingScale()
  const desk = useDesk()
  // In the desk's frame (plan 370) the bar stands under both pages, in the
  // frame's foot, and each key says when the card comes back if it is the
  // one pressed (the card's own review_preview, srs.py's
  // preview_reviews_bulk) and the digit that presses it. Before the answer
  // it is not there: the foot holds the turn and the hints.
  const panels = useContext(RunPanelsContext) && !specimen
  const foot = useContext(RunFootContext)
  const card = useContext(RunCardContext)
  const [pressed, setPressed] = useState(null)
  const pressedTimer = useRef(null)
  useEffect(() => () => clearTimeout(pressedTimer.current), [])

  // Best-first, and it must STAY that way -- the keyboard handler below
  // indexes this array positionally, so "1" means the best answer only
  // as long as index 0 IS the best answer. The bar renders worst-first
  // (see the JSX below), but that's a display-only reversal; reversing
  // the array instead would silently flip every digit shortcut. See
  // RatingBar.browser.test.jsx, which pins this contract on both bars.
  //
  // Which buttons those are is the learner's choice (settings → 学習):
  // four (wrong / almost / difficult / correct) or all six. Both send
  // the same 0..5 quality, so "1" is the best answer either way and the
  // digits keep their meaning across a switch. See domain/ratingScales.
  const QUALITY_BTNS = ratingButtons(scale ?? preferred, t)
  // A specimen stands inside a button, where only phrasing content goes.
  const Box = specimen ? 'span' : 'div'

  // Shared by the on-screen buttons and the keyboard shortcuts below,
  // so a rating fired either way gets the same tap feedback.
  function handleRate(q) {
    if (q > 2)
      playCorrect()
    else
      playWrong()
    setPressed(q)
    clearTimeout(pressedTimer.current)
    pressedTimer.current = setTimeout(() => setPressed(null), PRESSED_MS)
    onRate(q)
  }

  useEffect(() => {
    if (!active) return
    const handler = e => {
      // No input guard: a typed-answer run rates from its field. A field
      // that is not the answer's says so (`data-own-keys`): the asking's
      // (plan 131) is open beside a reopened line while this sentence
      // still waits for its grade, and "1" typed in a question is text.
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || dialogOpen()) return
      if (e.target?.closest?.('[data-own-keys]')) return
      const idx = e.key in AZERTY_INDEX ? AZERTY_INDEX[e.key] : parseInt(e.key) - 1
      // A letter parses to NaN, which no comparison rules out: only a
      // whole index in range is a rating.
      if (!Number.isInteger(idx) || idx < 0 || idx >= QUALITY_BTNS.length) return
      // The key is the rating's, and nothing else's: rated, the next
      // card is drawn before the browser types the key, and a fill-in
      // card's field, focused as it mounts, took the digit (feedback
      // 36). Its own field, still focused under the answer, took it too.
      e.preventDefault()
      handleRate(QUALITY_BTNS[idx].q)
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [active, onRate, QUALITY_BTNS.length])

  // Worst to best, as the bar draws them. `.map()` returns a new array,
  // so the `.reverse()` sorts that copy and never QUALITY_BTNS itself;
  // the digit is captured BEFORE the reverse, the only place it can be
  // read correctly, while the keyboard handler above keeps indexing the
  // untouched original.
  const tiles = QUALITY_BTNS.map((b, i) => ({ ...b, digit: i + 1 })).reverse()
  const best = QUALITY_BTNS[0].q

  // One key. A miss is a word under its verdict's lamp (券売機, plan
  // 203); a pass (正解, plan 180) is filled in its verdict's ink, a
  // check where the lamp would be. The --best mark
  // stays on the best answer the bar offers (QUALITY_BTNS[0] on every
  // scale, best-first), for the tests and the guide.
  function tile({ q, label, digit }) {
    const due = panels ? card?.review_preview?.[String(q)]?.due_in : null
    const when = panels ? dueFigure(due, t) : null
    const cls = [
      'rating-bar__btn',
      `rating-bar__btn--q${q}`,
      isKey(q) && 'rating-bar__btn--key',
      q === best && 'rating-bar__btn--best',
      !specimen && pressed === q && 'rating-bar__btn--pressed',
    ].filter(Boolean).join(' ')
    const mark = isKey(q) && !panels
      ? <CheckIcon size={18} className="rating-bar__btn-check" />
      : <span className="rating-bar__btn-lamp" aria-hidden="true" />
    if (specimen) {
      return (
        <span key={q} className={cls}>
          {mark}
          <span className="rating-bar__btn-label">{label}</span>
        </span>
      )
    }
    return (
      <button
        key={q}
        type="button"
        onClick={() => handleRate(q)}
        className={cls}
        /* The digits are NOT in display order: QUALITY_BTNS is
           best-first, so "1" is the best answer at the RIGHT end and
           the highest digit is the worst at the left. On a phone they
           are not drawn at all (numeric indices are noise on a
           thumb's control, and a thumb has no number row), so the
           shortcut is announced to assistive tech and shown on hover.
           On the desk (plan 113) there IS a keyboard under the hands,
           and undiscoverable-and-reversed was the bad pair: each tile
           prints its key in its corner, which is what makes the
           reversal readable. */
        aria-keyshortcuts={String(digit)}
        title={`${label} (${digit})`}
      >
        {desk && <kbd className="desk-kbd" aria-hidden="true">{digit}</kbd>}
        {/* The lamp (or a pass's check) says nothing the label does
            not -- it is the light, and the word under it is the name --
            so it is hidden from a screen reader. Its ink is the
            verdict's, the same as the run meter's segment
            (RunConsole.jsx). */}
        {mark}
        <span className="rating-bar__btn-label">{label}</span>
        {when && (
          <span className="desk-when" aria-hidden="true">{when.value} {when.unit}</span>
        )}
        {when && <span className="sr-only">{dueText(due, t)}</span>}
      </button>
    )
  }

  // The key just pressed stays down for its beat in the foot too, over
  // what the next card puts there.
  if (panels && !active && pressed === null) return null
  // On a phone the slot kept before the answer holds the card's hints
  // (plan 361, HintKeys): `hints` is their props, null once the card is
  // answered, so they are not back for the beat its stamp takes.
  const offers = !desk && !specimen && !active && hints?.available?.length > 0
  // Rendered even before the reveal, inert, so its space is RESERVED.
  // Returning null here used to make the bar appear out of nowhere on
  // reveal -- and because .stage is a centred flex column, adding
  // 58px of bar plus an 18px gap below the card pushed everything above
  // it up by half that. Measured on a vocab card: the card shrinks 7px
  // on reveal but moves up 34px, so the jump was almost entirely this.
  //
  // .rating-bar--idle is `visibility: hidden`, which (unlike opacity)
  // also takes the buttons out of the tab order and out of hit-testing,
  // so nothing is reachable before there is a card to rate. The
  // keyboard handler above is separately gated on `active`.
  const bar = (
    <Box className={`rating-bar${specimen ? ' rating-bar--specimen' : active ? '' : offers ? ' rating-bar--hints' : ' rating-bar--idle'}`} aria-hidden={specimen || (!active && !offers)} data-guide={guide}>
      {/* Worst to best, in DOM order too (and therefore tab and
          screen-reader order): the misses, then the passes, two
          groups of the same keys -- see index.css for why.

          The count rides on the container because the phone layout
          depends on it: six wrap to the four misses over the two keys,
          and nth-child cannot count its own siblings. */}
      <Box className={`rating-bar__buttons rating-bar__buttons--${QUALITY_BTNS.length}`} aria-hidden={offers || undefined}>
        <Box className="rating-bar__misses">{tiles.filter(b => !isKey(b.q)).map(tile)}</Box>
        <Box className="rating-bar__keys">{tiles.filter(b => isKey(b.q)).map(tile)}</Box>
      </Box>
      {offers && <HintKeys {...hints} />}
    </Box>
  )
  return panels && foot ? createPortal(bar, foot) : bar
}
