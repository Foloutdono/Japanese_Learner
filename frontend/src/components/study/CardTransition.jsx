import { useContext, useState, useRef, useLayoutEffect, useEffect } from 'react'
import { CardStamp } from './CardStamp'
import { CardBand, CardWay, StageMark } from './StageMark'
import { LadderMap } from './GrammarPlate'
import { RunCardContext, RunPanelsContext } from './runPanels'
import { playSfx } from '../../lib/audio'
import { useStudyPrefs } from '../../stores/studyPrefs'

// How long the outgoing card's own exit animation runs — must match
// the `card-transition-exit` duration in index.css exactly, since
// this is the timer that actually removes it from the DOM once the
// (CSS-driven) fade/lift is done.
const OUTGOING_MS = 220

/**
 * Wraps one screen's card content so switching cards is an animated
 * transition instead of an instant cut — a crossfade between the
 * outgoing and live card, with the container's height animating
 * between whatever each one naturally needs instead of snapping or
 * clipping.
 *
 * This used to also be responsible for routing a stage-promotion
 * stamp (see CardStamp.jsx) onto the right card, back when advance()
 * moved the deck on the instant a rating was picked — before the
 * review POST for the card just answered had any chance to resolve.
 * That's no longer how this works: Kana/Kanji/VocabScreen's
 * postReview() now holds the card in place and only calls advance()
 * once the XP toast and any stamp have actually finished (see the
 * `pendingGatesRef` bookkeeping in each screen). So by the time
 * `cardKey` below ever changes, there's nothing left pending on the
 * card being left behind — a stamp only ever has one card it could
 * possibly belong to: the current, still-live one. That's why this
 * component can now just render CardStamp directly over the live
 * card instead of keeping a separate "set aside" copy around to
 * catch a late arrival.
 *
 * `cardKey` — the current card's id, drives the crossfade. `children`
 * is always rendered live and up to date — it is NOT gated behind any
 * "did this actually change" check, because a screen's children can
 * carry live-updating props of their own (Kanji's `revealed={answered}`
 * inside its InlineReveal, for instance) that must never go stale
 * between real card swaps.
 *
 * `contentKey` is a separate, optional signal a screen can bump when
 * it knows the SAME card's content just changed size in place — right
 * now that's only Kanji/Vocab's re-translate-on-language-change (see
 * `card.lang` in those screens). It defaults to `cardKey`, so a screen
 * that never passes it (Kana) simply never triggers an in-place
 * re-measure — only a real card change ever does. This is the part
 * that used to be driven by comparing `children` for reference
 * equality, which broke down because JSX children are a fresh object
 * every render regardless of whether anything visually changed —
 * that mismatch was firing the in-place re-measure on essentially
 * every unrelated re-render (locked/toast/stamp/progress state
 * changes during postReview), each of which re-armed the height
 * transition. Most of those re-measures found identical before/after
 * heights, and a CSS transition between two equal values never fires
 * `transitionend` — so the height never made it back to `auto` and
 * stayed pinned to whatever px value happened to be measured,
 * cropping any later, taller card. Driving this off an explicit key
 * instead of object identity removes that entirely.
 *
 * `stamp` — `{ id, to, cardKey }`, the same shape CardStamp takes,
 * plus `cardKey` identifying which card it belongs to; only rendered
 * while it matches the live `cardKey`. `onStampDone` fires once a
 * shown stamp's animation genuinely finishes — mirrors CardStamp's
 * own onDone contract.
 *
 * `stage` — the live card's SRS stage ('new' | 'learning' |
 * 'mastered' | undefined), rendered as the word in the card's top
 * corner (see StageMark.jsx) rather than gated behind `cardKey` the
 * way `stamp` is — there's no "which card does this belong to"
 * ambiguity to resolve, it's always just whatever the current card's
 * own stage is, so it updates the instant `stage` does rather than
 * waiting on the crossfade. Omit it (or pass undefined) for card
 * sources that don't track a stage at all — StageMark itself renders
 * nothing in that case. While a press plays, the word steps aside for
 * the press's own caption, which lands in the same corner with the
 * new stage.
 *
 * `progress` — the live card's bar, 0 (new) to 1 (mastered), drawn as
 * a band along the card's foot (CardBand, plan 147). While a press
 * plays, the band moves to where that rating leaves the card (the
 * stamp's own `progress`, off the rating's review_preview). The band
 * is keyed on the card, so a new card's band appears where it is
 * rather than sliding from the last card's. A screen that never passes
 * `progress` (the browse, which rates nothing) draws no band.
 *
 * `ladder` — the card is on the grammar ladder (plan 194): its roundel
 * (GrammarPlate's PointLine) stands in the word's corner and says how
 * far the point has come, so the card draws neither the word nor the
 * band. A press still plays. On the desk's frame (plan 370) the opened
 * card says the point's whole walk along its foot instead (LadderMap),
 * where another card says its bar between its two ends (CardWay).
 *
 * `revealed` — whether the live card's answer is out. A learner who
 * turned off Réglages › Personalize's « progress before the answer »
 * (plan 349, stores/studyPrefs) sees neither the word nor the band
 * while the question stands: a card marked new or nearly mastered
 * tells how well it should be known before it is answered. A screen
 * with no answer to reveal (the browse) leaves it true.
 */
export function CardTransition({ cardKey, contentKey, stamp, onStampDone, stage, progress, ladder = false, revealed = true, className, guide, children }) {
  const effectiveContentKey = contentKey ?? cardKey
  const { stage_before_reveal: stageBefore } = useStudyPrefs()
  const showProgress = !ladder && (revealed || stageBefore)
  const panels = useContext(RunPanelsContext)
  const card = useContext(RunCardContext)
  const Band = panels ? CardWay : CardBand

  const [liveKey, setLiveKey] = useState(cardKey)
  const [liveContentKey, setLiveContentKey] = useState(effectiveContentKey)
  const [outgoing, setOutgoing] = useState(null) // { key, content } | null
  const [height, setHeight] = useState(null) // px while animating, null once settled to auto

  const liveRef = useRef(null)
  const prevHeightRef = useRef(null)
  // Always tracks the latest children, so that when a real card swap
  // happens we have last render's content ready to hand off to
  // `outgoing` — without needing `children` itself to be part of any
  // equality check.
  const lastChildrenRef = useRef(children)

  // "Adjust state during render" (see the React docs on storing
  // information from previous renders) — runs synchronously before
  // paint whenever cardKey or contentKey changes, so there's never a
  // frame where the outgoing card's content has already been
  // overwritten by the incoming one. `liveRef` still points at the
  // *old* DOM node at this point — the swap hasn't committed yet —
  // so this is also the one moment we can read its real height.
  //
  // Deliberate "adjust state during render" (React docs pattern):
  // reads liveRef.current before the DOM swap commits to capture the
  // outgoing card's real height, avoiding a one-frame flash. Rewriting
  // this into a useEffect reintroduces that flash. Flagged by the
  // newer react-hooks/refs rule (added for future React Compiler
  // compatibility) but correct under React's current runtime
  // semantics. Revisit only alongside an actual React Compiler
  // adoption decision — see plans/007-frontend-lint-triage.md.
  /* eslint-disable react-hooks/refs */
  if (cardKey !== liveKey) {
    prevHeightRef.current = liveRef.current?.offsetHeight ?? null
    setOutgoing({ key: liveKey, content: lastChildrenRef.current })
    setLiveKey(cardKey)
    setLiveContentKey(effectiveContentKey)
    playSfx('card-transition')
  } else if (effectiveContentKey !== liveContentKey) {
    // Same card, content refreshed in place (Kanji/Vocab's
    // re-translate-on-language-change) — no outgoing copy, just a
    // height re-measure in case the new text is longer or shorter.
    prevHeightRef.current = liveRef.current?.offsetHeight ?? null
    setLiveContentKey(effectiveContentKey)
  }
  lastChildrenRef.current = children
  /* eslint-enable react-hooks/refs */

  // Once the live card has actually rendered, animate the container
  // from whatever height the previous card left behind to this one's
  // real height — set the old height first (a same-frame no-op if
  // it's already there), then hand the target to the next frame so
  // the browser has something to transition *from*. If the two
  // heights turn out equal (common — most re-measures aren't a real
  // resize), skip the dance entirely: a CSS transition between two
  // identical values never fires `transitionend`, so going through
  // the pinned-height step here would leave the box permanently
  // stuck at that px value instead of tracking content normally.
  useLayoutEffect(() => {
    const el = liveRef.current
    if (!el) return
    const target = el.offsetHeight
    if (prevHeightRef.current == null || prevHeightRef.current === target) {
      setHeight(null)
      return
    }
    setHeight(prevHeightRef.current)
    const raf = requestAnimationFrame(() => setHeight(target))
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveKey, liveContentKey])

  useEffect(() => {
    if (!outgoing) return
    const timer = setTimeout(() => setOutgoing(null), OUTGOING_MS)
    return () => clearTimeout(timer)
  }, [outgoing?.key])

  // Once the height transition genuinely lands, let go of the
  // explicit pixel value so the box goes back to tracking its
  // content's real (auto) height — otherwise it'd stay pinned at a
  // stale number through any later reflow that has nothing to do
  // with this animation (MCQGrid appearing, a window resize…).
  const handleHeightTransitionEnd = (e) => {
    if (e.target === e.currentTarget && e.propertyName === 'height') {
      setHeight(null)
    }
  }

  // A stamp only ever belongs to the still-current card now, so
  // there's no routing to do — just show it whenever it matches.
  const showStamp = stamp?.cardKey === cardKey

  // …but a stamp we are NOT showing can never animate, and the screens
  // hold the next card until onStampDone fires (see each screen's
  // pendingGatesRef). So an unshowable stamp hangs the queue on an
  // animation that will never run — which is exactly what TodayScreen
  // did for as long as its two keys disagreed: the promotion stamp was
  // invisible AND the card froze behind it. Report it at once instead;
  // the ref keeps that to one report per stamp, since onStampDone is
  // an inline arrow at every call site and changes identity on every
  // render.
  const reportedRef = useRef(null)
  useEffect(() => {
    if (!stamp || showStamp || reportedRef.current === stamp.id) return
    reportedRef.current = stamp.id
    onStampDone?.()
  }, [stamp, showStamp, onStampDone])

  return (
    <div className={`quiz-card-stage${className ? ` ${className}` : ''}`} data-guide={guide}>
      <div
        className="card-transition"
        style={height != null ? { height } : undefined}
        onTransitionEnd={handleHeightTransitionEnd}
      >
        <div key={liveKey} ref={liveRef} className="card-transition-live">
          {children}
        </div>
        {outgoing && (
          <div key={outgoing.key} className="card-transition-outgoing" aria-hidden="true">
            {outgoing.content}
          </div>
        )}
      </div>
      {showStamp && <CardStamp transition={stamp} onDone={onStampDone} />}
      {showProgress && <StageMark stage={stage} pressed={showStamp} />}
      {showProgress && progress !== undefined && <Band
        key={liveKey}
        stage={showStamp && stamp.to ? stamp.to : stage}
        progress={showStamp && typeof stamp.progress === 'number' ? stamp.progress : progress}
      />}
      {panels && ladder && revealed && card?.step && <LadderMap card={card} />}
    </div>
  )
}