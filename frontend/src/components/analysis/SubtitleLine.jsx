import { useLayoutEffect, useMemo, useRef } from 'react'
import { isLooseRule, isMark, lineState, tokFurigana, tokRomaji } from './tokens'
import { coversToken, lineUnits, numberedPointsOf } from './grammarSpans'
import { tokenTimes, sungAt } from './wordTimes'

// ── 字幕 — the sentence under the picture (plan 134) ─────────────
// The desk's analyser draws the focused Sentence where a subtitle
// stands: on the player's sumi, under the video, the reading over each
// word that needs one and the SRS speaking through the rule under it,
// as the stage's line does (lineState). Each word is a button that puts
// it in focus -- the card beside the words list and the entry in the
// right column follow it.
//
// A grammar point -- a construction or a particle's marker, the rows of
// GrammarPoints -- is framed on the words it sits on: a hairline, and
// no number since plan 325 (the owner's pick B of the canvas "Tsuji
// grammar highlights"). A card and its place in the sentence are found
// from either by the light: the card in hand lights its words, and
// their frame takes the ring's weight. The words inside a frame stand
// together, as the one word they make. A word two points cover is
// framed once, by the first. A particle no point is written on is framed
// too (plan 363): every part of the line is lit, and pressed, opens the
// card that explains it. A mark is no button and stands with its word:
// a line never opens on 、.
//
// 字幕の流れ (2026-09-27): while the video is inside the line, its words
// are read out as they are said -- the words to come faded, the word
// being said filling from its first letter to its last, the words said
// whole (components/analysis/wordTimes.js). Ink only, through a mask:
// the tint is the focused word's and a rule's, the rule under the word
// is the SRS's, and each word keeps its own colour. `playhead` is the
// player's clock (components/analysis/playhead.js): read every frame
// while the video plays, and on each poll while it does not, since a
// paused clock moves only by a seek. `timing` is what the whole track
// says about its words (wordTimes.js's passageTiming), for a line it
// did not time word by word.
//
// `romaji` (plan 263, the phone's Affichage sheet) writes each word's
// sound under its rule, in Latin letters: never on the word, which
// stays the thing being read.
export function SubtitleLine({ analysis, index, setIndex, lit = null, t, playhead = null, playing = false, timing = null, romaji = false }) {
  const tokens = analysis?.tokens ?? analysis?.words ?? []
  const units = lineUnits(tokens, numberedPointsOf(analysis), { isMark, loose: isLooseRule })
  const lineRef = useRef(null)
  useSung(analysis, playhead, playing, lineRef, timing)

  const word = i => {
    const w = tokens[i]
    const cls = `tok tok--${lineState(w, analysis?.grammar)}${i === index ? ' tok--on' : ''}${lit && coversToken(lit, w) ? ' tok--lit' : ''}`
    const said = (
      <>
        <span className="tok__furi" lang="ja">{tokFurigana(w)}</span>
        <span className="tok__word">{w.surface}</span>
        {romaji && <span className="tok__ro" lang="ja-Latn">{tokRomaji(w)}</span>}
      </>
    )
    if (isMark(w)) return <span key={i} className={cls} lang="ja">{said}</span>
    return (
      <button
        key={i}
        type="button"
        onClick={() => setIndex(i)}
        className={cls}
        aria-label={t.jumpToTokenNamed(w.surface)}
        aria-pressed={i === index}
        lang="ja"
      >
        {said}
      </button>
    )
  }

  const out = units.map(({ lead, run, tail, framed }) => {
    // The point's words read as the one word they make (plan 272): て +
    // くれる is てくれる, の + で is ので, each still a word of its own to
    // press, but no gap between them.
    const body = framed
      ? (
        <span key={`pt-${run[0]}`} className="anl-subs__pt">
          <span className="anl-subs__words">{run.map(word)}</span>
        </span>
      )
      : run.map(word)
    if (!lead.length && !tail.length) return body
    return <span key={`mk-${run[0]}`} className="anl-subs__keep">{lead.map(word)}{body}{tail.map(word)}</span>
  })

  return (
    <div
      ref={lineRef}
      className="tok-line anl-subs__line"
      role="group"
      aria-label={analysis?.text}
      lang="ja"
    >
      {out}
    </div>
  )
}

// Which word the clock is on, and how far through it, written straight
// onto the line: `data-sung` on it while the clock is inside it, and on
// every word its --said -- 100% said, the word being said as far as it
// has got, 0% to come. Never through React: a word handed over as state
// was drawn a frame before its class caught up, the word just said
// flicking back to faded at every change of word, and the line re-rendered
// with it. Written in the same frame for every word, only where a value
// moved, the line reads whole at every moment.
function useSung(analysis, playhead, playing, lineRef, timing) {
  const times = useMemo(() => (playhead ? tokenTimes(analysis, timing) : null), [analysis, playhead, timing])
  // A layout effect, so a new line is drawn sung, or plain, on its first
  // frame -- and without asking the browser for a frame at all, which it
  // gives no page it is not drawing (a paused clock is read on the poll).
  useLayoutEffect(() => {
    const line = lineRef.current
    if (!line) return undefined
    if (!times) {
      paintSung(line, null)
      return undefined
    }
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const read = () => paintSung(line, sungAt(times, playhead.at()), reduced)
    read()
    if (!playing) return playhead.subscribe(read)
    const raf = { frame: 0 }
    const sweep = () => {
      read()
      raf.frame = requestAnimationFrame(sweep)
    }
    raf.frame = requestAnimationFrame(sweep)
    return () => cancelAnimationFrame(raf.frame)
  }, [times, playhead, playing, lineRef])
}

function paintSung(line, at, reduced = false) {
  const words = line.querySelectorAll('.tok')
  if (!at) {
    line.removeAttribute('data-sung')
    words.forEach(el => {
      el.style.removeProperty('--said')
      if (!el.getAttribute('style')) el.removeAttribute('style')
    })
    return
  }
  if (!line.hasAttribute('data-sung')) line.setAttribute('data-sung', '')
  words.forEach((el, i) => {
    // Reduced motion: the word lights whole, no sweep across it.
    const said = i < at.index ? 100 : i > at.index ? 0 : reduced ? 100 : Math.round(at.progress * 100)
    const value = `${said}%`
    if (el.style.getPropertyValue('--said') !== value) el.style.setProperty('--said', value)
  })
}
