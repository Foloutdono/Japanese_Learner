import { useRef, useEffect, useState, useCallback } from 'react'
import { useLang } from '../../LangContext'
import { StrokeOrderAnimation } from './StrokeOrderAnimation'
import { StrokeZoom } from './StrokeStudy'
import { playClick } from '../../lib/audio'
import { UndoIcon, CheckIcon } from '../ui/Icons'
import { api } from '../../lib/origin'

// The board stays a fixed sumi slab: it's the writing surface, and it
// has to stay dark enough for pale ink in either theme. A style with a
// paper of its own says so in --brush-board (Dream lake's is clear: the
// sheet draws the paper under the canvas, and hands the brush a dark ink).
const CANVAS_BOARD_COLOR = '#201d24'

// The ink is the 筆 the sheet defines (see the brush block in
// index.css). Canvas takes numbers rather than custom properties, so
// rather than keep a second palette in JavaScript — which is exactly
// how the old hardcoded CANVAS_STROKE_COLOR drifted out of step with
// the sheet — the value is read back off the computed style at
// the moment it's needed. Resolved per stroke, not once at module
// load, so a theme change mid-session takes effect on the very next
// line without a remount. The literal below is only the last resort
// when there is no computed style to read, and is --text-on-panel's
// own value, the ink the sheet hands out for a sumi surface.
const FALLBACK_INK = '#f3ecdf'

// The board's backing store, and the units the brush is written in.
// --brush-width: 5 is about 2% of a 260-unit board — near KanjiVG's
// own 3/109 — so the store cannot simply be raised: 5 backing pixels
// on a 640-unit board is a hairline. The board now runs to 440 CSS px
// where a phone used to give it about 130, and 260 backing pixels
// stretched that far is a visibly blocky line, so the store is raised
// and every brush number scales with it.
const BOARD_UNITS = 260
const BOARD_PX    = 640
const BOARD_SCALE = BOARD_PX / BOARD_UNITS

function brush() {
  if (typeof window === 'undefined') return { ink: FALLBACK_INK, width: 5, blur: 0 }
  const css = getComputedStyle(document.documentElement)
  const ink = css.getPropertyValue('--brush-ink').trim()
  const width = parseFloat(css.getPropertyValue('--brush-width'))
  const blur = parseFloat(css.getPropertyValue('--brush-blur'))
  return {
    ink: ink || FALLBACK_INK,
    width: Number.isFinite(width) ? width : 5,
    blur: Number.isFinite(blur) ? blur : 0,
  }
}

// Everything a stroke needs, applied together — the two draw handlers
// and the initial clear all have to agree, and they only do if they
// ask the same function.
function applyBrush(ctx) {
  const { ink, width, blur } = brush()
  const scaled = width * BOARD_SCALE
  ctx.strokeStyle = ink
  ctx.fillStyle   = ink
  ctx.lineWidth   = scaled
  ctx.lineCap     = 'round'
  ctx.lineJoin    = 'round'
  // 滲み — ink bleeding into wet paper. The only brush that sets this.
  ctx.filter = blur > 0 ? `blur(${blur * BOARD_SCALE}px)` : 'none'
  return scaled
}

// KanjiVG files are one per CHARACTER, so this takes a character, not a
// string. See StrokeRef for why that distinction is load-bearing.
function charToSvgUrl(char) {
  const codepoint = char.codePointAt(0).toString(16).padStart(5, '0')
  return api(`/kanjivg/${codepoint}.svg`)
}

// ── 朱書き — the correction, laid over the learner's own line ──
// Not printed beside it: two glyphs are only comparable when they
// share a frame, and a board the size of a thumbnail was the price of
// the second panel. Faint enough that the learner's own ink stays the
// reading. The animation is deliberately NOT here — it is one tap away
// in the entry's own sheet (the 🔍 on the card above), which is where
// a learner goes to be taught the order rather than checked on the
// shape.
//
// One glyph per CHARACTER, for the same reason StrokeRef splits: 81 of
// the 224 kana entries are two characters (きゃ, しゅ, ジョ), and
// codePointAt(0) of the pair asks for the wrong file without erroring.
function Ghost({ char }) {
  const chars = [...(char ?? '')]
  if (!chars.length) return null
  return (
    <div className="canvas-ghost" role="img" aria-label={char}>
      {chars.map((c, i) => <GhostGlyph key={`${c}-${i}`} char={c} />)}
    </div>
  )
}

// Its own failure state, so one glyph KanjiVG has no file for doesn't
// blank the other half of a combination. The fallback draws the
// character itself as SVG text rather than as CSS type: it has to fill
// whatever square the board turned out to be, and a font-size cannot.
function GhostGlyph({ char }) {
  const [failed, setFailed] = useState(false)
  // Stable, or StrokeOrderAnimation's parse effect re-runs every render.
  const onError = useCallback(() => setFailed(true), [])

  if (failed) {
    return (
      <svg className="canvas-ghost__glyph" viewBox="0 0 100 100" aria-hidden="true">
        <text x="50" y="50" textAnchor="middle" dominantBaseline="central" fontSize="84">{char}</text>
      </svg>
    )
  }
  return (
    <StrokeOrderAnimation
      src={charToSvgUrl(char)}
      still
      className="canvas-ghost__glyph"
      onError={onError}
    />
  )
}

// ── Shared canvas drawing logic ───────────────────────────
// `ghost` is the character to lay over the board once the answer is
// out — null while the learner is still answering.
// `eraser` is the erase button under the board; the quiz passes false
// and prints its own beside Show the answer.
function Canvas({ canvasRef, onClear, resetKey, ghost, eraser = true }) {
  const { t } = useLang()
  const drawing = useRef(false)
  const lastPos = useRef(null)

  // Re-clears whenever resetKey changes (pass the card's id) —
  // previously this only ran once on mount, so if the parent
  // DrawingQuiz/DrawingOverlay instance was reused across cards
  // instead of remounting, the board kept whatever was drawn on the
  // very first card and never wiped it for any card after that.
  useEffect(() => { clear() }, [resetKey])

  function getPos(e, canvas) {
    const rect   = canvas.getBoundingClientRect()
    const scaleX = canvas.width  / rect.width
    const scaleY = canvas.height / rect.height
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top)  * scaleY,
    }
  }

  function clear() {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    // The board is wiped with the filter off — a blurred brush must
    // not soften the edges of the slab it's drawn on.
    ctx.filter = 'none'
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--brush-board').trim() || CANVAS_BOARD_COLOR
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    applyBrush(ctx)
    onClear?.()
  }

  // Pointer events — one handler set for mouse, pen and finger. This
  // was a mouse pair plus a touch pair, and the touch pair called
  // preventDefault() from React's touchmove, which React registers as
  // PASSIVE: the call was a console error on every stroke and never
  // did anything. What actually keeps a finger from scrolling the page
  // is .canvas-board's `touch-action: none`. Capturing the pointer
  // keeps a stroke alive when the finger drifts off the board.
  function startDraw(e) {
    if (e.button != null && e.button !== 0) return
    drawing.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const canvas = canvasRef.current
    const pos    = getPos(e, canvas)
    lastPos.current = pos
    const ctx = canvas.getContext('2d')
    // The dot that makes a single tap leave a mark. Sized off the
    // brush, so the fine 面相筆 doesn't start every stroke with a blob
    // three times the width of the line that follows it.
    const width = applyBrush(ctx)
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, width / 2, 0, Math.PI * 2)
    ctx.fill()
  }

  function draw(e) {
    if (!drawing.current) return
    const canvas = canvasRef.current
    const ctx    = canvas.getContext('2d')
    const pos    = getPos(e, canvas)
    ctx.beginPath()
    ctx.moveTo(lastPos.current.x, lastPos.current.y)
    ctx.lineTo(pos.x, pos.y)
    ctx.stroke()
    lastPos.current = pos
  }

  function stopDraw(e) {
    drawing.current = false
    lastPos.current = null
    const el = e.currentTarget
    if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId)
  }

  return (
    <div className="canvas-wrap">
      {/* field → holder: the field is the room the board may grow
          into (on a phone, whatever the stage has left), the holder is
          the square it settles at, and the board and its correction
          both fill the holder so the two glyphs share one frame. */}
      <div className="canvas-field">
        <div className="canvas-holder">
          <canvas
            ref={canvasRef}
            width={BOARD_PX} height={BOARD_PX}
            className="canvas-board"
            onPointerDown={startDraw} onPointerMove={draw}
            onPointerUp={stopDraw}    onPointerCancel={stopDraw}
          />
          {/* 田 -- the practice sheet's dashed cross, four squares to
              place the strokes against. Over the slab, under the
              correction, and never in the ink: it is not drawn on the
              canvas, so an erase keeps it and nothing reads it back. */}
          <div className="canvas-grid" aria-hidden="true" />
          {ghost && <Ghost char={ghost} />}
        </div>
      </div>
      {eraser && (
        <button onClick={() => { playClick(); clear() }} className="canvas-clear-btn">
          <UndoIcon size={14} /> {t.eraseBtn}
        </button>
      )}
    </div>
  )
}

// ── Stroke order reference panel ──────────────────────────
// One character's stroke-order animation, owning its own failure state so
// one missing glyph in a combination doesn't blank the others.
function StrokeGlyph({ char }) {
  const { t } = useLang()
  const [failed, setFailed] = useState(false)
  // Stable, or StrokeOrderAnimation's parse effect re-runs every render.
  const onError = useCallback(() => setFailed(true), [])

  // No reset effect needed: the caller (StrokeRef below) already keys
  // each StrokeGlyph by `${c}-${i}`, which embeds the character itself
  // — so a changed `char` always means a fresh mount, and `failed`
  // starts back at false for free instead of needing to be reset.

  if (failed) {
    return <div className="stroke-ref__fallback" style={{ display: 'flex' }}>{t.notAvailable}</div>
  }
  // A tap opens it big, with the calque to trace it on (plan 268).
  return (
    <StrokeZoom src={charToSvgUrl(char)} glyph={char} className="stroke-ref__img">
      <StrokeOrderAnimation src={charToSvgUrl(char)} loop onError={onError} />
    </StrokeZoom>
  )
}

// The overlay's reference panel: the animation, the glyph, its
// meaning. The quiz used to render this too, with the meaning
// suppressed — .canvas-ghost replaced that call, so the switch went
// with it.
function StrokeRef({ kanji, meaning }) {
  const { t } = useLang()

  // ── One animation per character, not per string ──
  // 81 of the 224 kana entries are combinations — きゃ, しゅ, ジョ — two
  // characters each. The old code took codePointAt(0) of the whole string
  // and asked for that one file, so a third of all kana cards animated き
  // while the card said きゃ. Nothing errored: a valid SVG for the wrong
  // character loads perfectly, and the learner has no way to notice they
  // are being taught the wrong strokes.
  //
  // Spread, not split(''), so a character outside the BMP stays intact
  // rather than being torn into surrogate halves.
  const chars = [...(kanji ?? '')]

  return (
    <div className="stroke-ref">
      <div className="stroke-ref__label">{t.strokeOrder}</div>
      <div className={`stroke-ref__frame${chars.length > 1 ? ' stroke-ref__frame--multi' : ''}`}>
        {chars.map((c, i) => <StrokeGlyph key={`${c}-${i}`} char={c} />)}
      </div>
      <div className="stroke-ref__meaning-wrap">
        <CharDisplay char={kanji} size={32} />
        {meaning && <div className="stroke-ref__meaning">{meaning}</div>}
      </div>
    </div>
  )
}

// Local mini version of QuizComponents' CharDisplay — kept self-contained
// here to avoid a cross-import just for one glyph; same CSS class/vars.
function CharDisplay({ char, size = 110 }) {
  return (
    <div className="char-display" style={{ '--char-size': `${size}px`, '--char-font': 'inherit' }}>
      {char}
    </div>
  )
}

// ── MODE 1: Fullscreen overlay (post-wrong-answer remediation) ──
// Used when the SRS review was already submitted and we just want practice.
// onDone → goes to next card.
export function DrawingOverlay({ kanji, meaning, onDone, resetKey }) {
  const { t }      = useLang()
  const canvasRef  = useRef(null)

  return (
    <div className="drawing-overlay">
      <div className="drawing-overlay__label">{t.writingPractice}</div>
      <div className="drawing-overlay__panels">
        <div className="canvas-wrap">
          <div className="stroke-ref__label">{t.yourDrawing}</div>
          <Canvas canvasRef={canvasRef} resetKey={resetKey ?? kanji} />
        </div>
        <StrokeRef kanji={kanji} meaning={meaning} />
      </div>
      <button onClick={() => { playClick(); onDone() }} className="btn-primary drawing-overlay__continue">
        <CheckIcon size={14} /> {t.continueBtn}
      </button>
    </div>
  )
}

// ── MODE 2: Inline quiz phase (phase 4) ──
// Shows the prompt, user draws, clicks validate, sees the correction
// laid over their own line, then rates. onValidate() → parent shows
// RatingBar.
export function DrawingQuiz({ kanji, onValidate, resetKey }) {
  // A fresh card must snap back to the undrawn/unrevealed state —
  // without this, DrawingQuiz kept reusing the same component instance
  // across cards (React doesn't remount it just because the props
  // changed), so `revealed` stayed true and the canvas kept whatever
  // was drawn for the very first card, which is exactly the "only
  // works for the first card" bug. Rather than an effect resetting
  // state, the interactive part is a child keyed on the card's own
  // identity — a fresh mount's `useState(false)` already starts
  // correctly, no reset needed.
  return (
    <DrawingQuizCard
      key={resetKey ?? kanji}
      kanji={kanji}
      onValidate={onValidate}
      resetKey={resetKey}
    />
  )
}

function DrawingQuizCard({ kanji, onValidate, resetKey }) {
  const { t }          = useLang()
  const canvasRef      = useRef(null)
  const [revealed, setRevealed] = useState(false)
  // Each erase is a new key for the board, which clears on a new one.
  const [wipes, setWipes] = useState(0)

  function handleValidate() {
    playClick()
    setRevealed(true)
    onValidate()
  }

  return (
    <div className="drawing-quiz">
      {/* .prompt-card gives this the exact same elevated surface every
          other quiz interaction sits on — without it this floated
          straight on the page background, the one card-less screen in
          the app. One panel now, not two: the board is the whole card,
          and the correction arrives on it rather than beside it (see
          Ghost above), which is what buys the board its size. No label
          over it either — a sumi square with a brush on it is a
          drawing surface, and DESIGN.md's second rule is to say less. */}
      <div className="prompt-card drawing-quiz__card">
        <Canvas
          canvasRef={canvasRef}
          resetKey={`${resetKey ?? kanji}:${wipes}`}
          ghost={revealed ? kanji : null}
          eraser={false}
        />
      </div>

      {/* The card's two actions on one row: Show the answer, and the
          eraser beside it, small -- the board takes the height the
          eraser's own row under it used to. */}
      <div className="drawing-quiz__actions">
        {/* Validate button — only before revealed. Spent, it stays in
            the DOM, inert and unseen: on the desk's panels it keeps its
            room, so the board, which takes what the column leaves, does
            not grow under the correction the moment it lands. Everywhere
            else it is display: none, as good as gone (index.css). */}
        <button
          onClick={revealed ? undefined : handleValidate}
          className={`btn-primary drawing-quiz__validate${revealed ? ' drawing-quiz__validate--spent' : ''}`}
          disabled={revealed}
          inert={revealed}
          aria-hidden={revealed || undefined}
        >
          {t.revealAnswer}
        </button>
        <button
          type="button"
          onClick={() => { playClick(); setWipes(w => w + 1) }}
          className="canvas-clear-btn drawing-quiz__clear"
        >
          <UndoIcon size={14} /> {t.eraseBtn}
        </button>
      </div>
    </div>
  )
}

// ── Default export: fullscreen overlay (backwards compat) ──
export default DrawingOverlay