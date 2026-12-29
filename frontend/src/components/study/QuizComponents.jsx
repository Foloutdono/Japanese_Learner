import { useState, useEffect, useRef, useCallback, useContext } from 'react'
import { createPortal } from 'react-dom'
import { useLang } from '../../LangContext'
import { playClick, playFlip, playArrival } from '../../lib/audio'
import { FuriganaWord, Readings, ReadingGroup, ReadingShares } from './Readings'
import { ReadingsHelp } from './ReadingsHelp'
import { countUse } from '../../lib/screenTrail'
import { formatGlossLine, glossParts, shortGlosses } from './gloss'
import { Loading } from '../ui/Loading'
import { DictionaryLookupSheet, SpeakIcon, speakJapanese } from '../dictionary/DictionaryDetail'
import { BreakdownSheet } from './BreakdownSheet'
import { CheckIcon, CheckCircleIcon, XCircleIcon, ChevronIcon, SearchIcon, BooksIcon, TextLinesIcon } from '../ui/Icons'
import { GrammarLessonSheet } from './GrammarLesson'
import { CHOICE_KEY_INDEX } from '../../domain/choiceKeys'
import { cardShape, wordForm } from '../../domain/cardShape'
import { HINTS } from '../../domain/studyModes'
import { useDesk } from '../../hooks/useDesk'
import { EntryDockContext } from './entryDock'
import { RunCardContext, RunConsoleContext, RunFootContext, RunPanelsContext } from './runPanels'
import { LookupWatchContext } from './lookupWatch'
import { publishEntry, withdrawEntry } from '../../stores/deskEntry'
import { EnterKey } from '../chrome/DeskKeys'
import { composing, runKey } from '../../lib/keyGuards'
import { dialogOpen } from '../../lib/dialogOpen'
import { useStudyPrefs } from '../../stores/studyPrefs'

// ── Is the page actually cramped? ──────────────────────────
// Replaces a blind `window.innerWidth < 480` check: that treated
// every phone as tight on space, even ones with a short card and
// plenty of room to spare (nothing to gain by shrinking rows then).
// This checks whether the page genuinely overflows the viewport —
// re-checked on resize and shortly after each render, since layout
// (the reveal animation, the rating bar appearing) can change page
// height without firing a resize event.
function useIsCramped() {
  const [cramped, setCramped] = useState(false)
  useEffect(() => {
    const check = () => setCramped(document.documentElement.scrollHeight > window.innerHeight - 20)
    check()
    window.addEventListener('resize', check)
    const id = window.setTimeout(check, 350)
    return () => {
      window.removeEventListener('resize', check)
      window.clearTimeout(id)
    }
  }, [])
  return cramped
}

// ── Big kana/kanji display ────────────────────────────────
// `variant` is the study specimen's two rungs (see --fs-specimen-glyph/
// -word in index.css): 'glyph' for one character, kana or kanji, 'word'
// for a vocab word or short phrase. Plan 048 replaced the numeric `size`
// props CardPrompt.jsx used to pass here -- each turned into a bare px
// string on --char-size -- with these two tokens, because the content
// only ever needed two sizes and the numbers were drifting for no
// stated reason (kana at 110px, kanji at 100px, no one had decided they
// should differ).
//
// CharDisplay is shared well beyond CardPrompt.jsx -- KanaScreen,
// KanjiScreen and VocabScreen import it directly
// with their own numeric `size` props, none of it plan 048's to touch.
// `variant` is opt-in, not a new default: it picks WHICH size, and no
// `variant` (the only shape those callers pass) still means the same
// `size ?? 110` it always did.
//
// What is no longer split between the two paths is what that size
// MEANS. Both now hand it to --char-size and let the stylesheet do the
// arithmetic, because the rung is a ceiling and the fit that enforces
// it lives in CSS (see .char-display). A path that set font-size
// inline would simply out-rank that fit -- which is how the same
// overflow could have been fixed on CardPrompt's card and left
// standing on VocabRun's.
const SPECIMEN_SIZE = {
  glyph: 'var(--fs-specimen-glyph)',
  word: 'var(--fs-specimen-word)',
}

export function CharDisplay({ char, variant, size }) {
  // How many characters have to share the box. The rung is a CEILING
  // now, not a size (see .char-display), and this is the divisor that
  // fits a long word under it -- the same --len the dictionary tile
  // sets on its own headword, and for the same reason: at 72px
  // とうもろこし is 440px of one nowrap line, which on a 390px phone
  // printed off BOTH edges of the card.
  //
  // Spread, not .length: a surrogate pair is one character on screen
  // and would otherwise count twice and halve the word.
  const len = [...(char ?? '')].length || 1

  if (variant) {
    return (
      <div
        className="char-display"
        style={{ '--char-size': SPECIMEN_SIZE[variant], '--char-font': variant === 'glyph' ? 'var(--glyph-font, var(--font-jp))' : undefined, '--len': len }}
      >
        {char}
      </div>
    )
  }
  // --char-size, not a bare `fontSize`/`height` pair. This path used to
  // set both inline -- it never set --char-size, so the class's own
  // `calc(var(--char-size, 110px) * 1.15)` would have fallen back to
  // 110px regardless of `s` (a real bug the first draft of this had).
  // Setting the variable instead fixes that at the source AND lets the
  // fit above reach this path: an inline font-size would have won over
  // the class's clamp, leaving VocabRun's own size={72} specimen -- the
  // very card the overflow was reported on -- running off the edges
  // while CardPrompt's identical one behaved.
  const s = size ?? 110
  return (
    <div
      className="char-display"
      style={{ '--char-size': `${s}px`, '--len': len, fontFamily: s >= 60 ? undefined : 'inherit' }}
    >
      {char}
    </div>
  )
}

// ── The register a word card expects (plan 376) ────────────
// 明日 is two cards, あした and あす, and the bare word cannot say which is
// asked: under the question, the pair's registers, the one asked
// underlined (the owner's pick B). Nothing on any other card.
export function CardRegister({ card, t }) {
  const asked = t.cardRegister?.[card?.register]
  if (!asked) return null
  return (
    <div className="card-register" role="img" aria-label={t.cardRegisterAsk(asked)}>
      {(card.registers ?? [card.register]).map(r => (
        <span key={r} className={`card-register__name${r === card.register ? ' card-register__name--asked' : ''}`}>
          {t.cardRegister[r]}
        </span>
      ))}
    </div>
  )
}

// ── MCQ answer row ─────────────────────────────────────────
// An editorial hairline row, not a boxed button — the same visual
// language as LevelSelector/ModeSelector, so the choice always reads
// as "pick a row from a list" everywhere in the app, quiz included.
// `display` is what the row shows; `choice` stays the raw value every
// comparison below runs on. Keeping those separate is deliberate: a
// meaning choice gets normalised for reading (see formatGlossLine),
// and if that normalised text were also what "did the user pick the
// right answer" compared, then any two options whose raw strings
// differed only in punctuation would start grading as the same answer.
// `keyHint` (the desk, plan 113): the row's index is the key that
// answers it, so it prints the digit the number row types — 1, not 01,
// as the exam's rows already do — and the button names its shortcut.
// Only the first four are bound (domain/choiceKeys).
export function MCQButton({ choice, display, correct, selected, answered, onClick, index, cramped, keyHint = false }) {
  const isCorrect  = choice === correct
  const isSelected = choice === selected
  // A filler is any choice that isn't the right answer and wasn't the
  // one picked — once revealed, it's just noise, so it collapses away
  // (see .mcq-row--filler) instead of sitting there unanswered-looking.
  const isFiller   = answered && !isCorrect && !isSelected

  let variant = ''
  if (answered && isCorrect) variant = ' mcq-row--correct'
  else if (answered && isSelected) variant = ' mcq-row--wrong'
  if (isFiller) variant += ' mcq-row--filler'

  if (answered && cramped) {
    variant += ' mcq-row--small'
  }

  return (
    <button
      onClick={onClick}
      disabled={answered}
      aria-hidden={isFiller}
      className={`mcq-row${variant}`}
      aria-keyshortcuts={keyHint && index < 4 ? String(index + 1) : undefined}
    >
      <span className="mcq-row__accent" aria-hidden="true" />
      <span className="mcq-row__index">{keyHint ? String(index + 1) : String(index + 1).padStart(2, '0')}</span>
      <span className="mcq-row__text">{display ?? choice}</span>
    </button>
  )
}


// ── MCQ choices list ───────────────────────────────────────
// `formatChoice` is an optional display transform for the choice text
// (a grammar pattern's furigana); options that are kanji or romaji pass
// nothing and are left untouched. `glosses` says the options are
// meanings: a packed "to appear,to leave" reads properly, cut to the
// glosses a row has room for while it is asked (shortGlosses), and
// answered, the rows that stay say theirs whole, since the card does
// not repeat the answer.
// Only the rendered text changes; `choices`/`correct` stay raw for
// keying and grading (see MCQButton).
export function MCQGrid({ choices, correct, selected, answered, onAnswer, formatChoice, glosses = false }) {
  const cramped = useIsCramped()
  const desk = useDesk()

  // One shared entry point for an answer, whether it came from a
  // mouse click on MCQButton or a number-key shortcut below — so the
  // click sound never gets forgotten on one path but not the other.
  function handleAnswer(choice) {
    playClick()
    onAnswer(choice)
  }

  useEffect(() => {
    if (answered) return
    const handler = e => {
      if (!runKey(e)) return
      const idx = CHOICE_KEY_INDEX[e.key]
      if (idx !== undefined && idx < choices.length) {
        handleAnswer(choices[idx])
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [choices, answered, onAnswer])

  const short = glosses && !answered ? shortGlosses(choices) : null
  const shown = (choice, i) => {
    if (glosses) return short?.[i] ?? formatGlossLine(choice)
    return formatChoice ? formatChoice(choice) : choice
  }

  return (
    <div className={`mcq-list${glosses ? ' mcq-list--glosses' : ''}`}>
      {choices.map((choice, i) => (
        <MCQButton
          key={choice}
          choice={choice}
          display={shown(choice, i)}
          correct={correct}
          selected={selected}
          answered={answered}
          index={i}
          cramped={cramped}
          keyHint={desk}
          onClick={() => handleAnswer(choice)}
        />
      ))}
    </div>
  )
}

// ── Type input + submit + result ──────────────────────────
// `isCorrect` is optional and overrides the built-in comparison, which is
// a plain case-insensitive string match. Japanese needs more than that:
// several romanisations are equally standard, so kana typing passes a
// lenient comparator (see lib/romaji.js) rather than telling a learner who
// typed "si" for し that they were wrong. Callers with a single unambiguous
// answer can keep omitting it.
export function TypeInput({
  value, onChange, onSubmit, submitted, answer,
  placeholder, inputStyle = {}, wrongExtra = null, isCorrect: isCorrectProp,
}) {
  const { t } = useLang()
  const isCorrect = isCorrectProp ?? (value.trim().toLowerCase() === answer?.toLowerCase())

  return (
    <div>
      <input
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !composing(e)) { playClick(); onSubmit() } }}
        placeholder={placeholder ?? t.typeAnswer}
        disabled={submitted}
        autoFocus
        className="field quiz-input"
        style={inputStyle}
      />
      {!submitted && (
        <button onClick={() => { playClick(); onSubmit() }} className="btn-primary quiz-submit">
          {t.submit}
        </button>
      )}
      {submitted && (
        <div className={`quiz-result ${isCorrect ? 'quiz-result--correct' : 'quiz-result--wrong'}`}>
          {isCorrect
            ? <><CheckCircleIcon size={16} /> {t.correct}</>
            : <><XCircleIcon size={16} /> {t.wrong} {answer}</>}
          {!isCorrect && wrongExtra}
        </div>
      )}
    </div>
  )
}

// ── Done message ──────────────────────────────────────────
// Two endings, one component. The plain one means the deck is
// genuinely exhausted. The paced one (pace + onExtra) means the
// session ended because today's new-item target is met — the deck has
// more, the day's quota doesn't. Framed as a terminus announcement
// rather than an achievement-with-an-asterisk: the target WAS the
// plan (the onboarding projection was drawn from it), so meeting it
// is arrival, and the 臨時列車 button is how a learner who wants more
// boards the extra train anyway — the cap is a default, never a lock.
// `then` is one more way on from the end, offered quietly over the way
// back: a kanji run's « Drill these kanji » (plan 353).
export function DoneMessage({ onBack, pace, onExtra, then = null }) {
  const { t } = useLang()
  const desk = useDesk()
  // 机 (plan 115): Enter takes the way back, the one filled action.
  const back = () => { playClick(); onBack() }
  const enterCap = desk && <kbd className="desk-kbd" aria-hidden="true">{t.keyEnter}</kbd>
  const thenButton = then && (
    <button type="button" onClick={() => { playClick(); then.onClick() }} className="btn-depart btn-depart--ghost quiz-done__extra">
      <span className="btn-depart__jp">{then.label}</span>
    </button>
  )

  // The end of a session had no sound at all — the one moment in a
  // study run that is unambiguously an achievement. Guarded against
  // StrictMode's double effect, which would otherwise flam it.
  // Reaching the day's target keeps the same arrival: it IS the day's
  // scheduled terminus.
  const sounded = useRef(false)
  useEffect(() => {
    if (sounded.current) return
    sounded.current = true
    playArrival()
  }, [])

  if (pace && onExtra) {
    return (
      <div className="quiz-done quiz-done--pace">
        <span className="quiz-done__mark" aria-hidden="true"><CheckIcon size={26} /></span>
        {/* The terminus's name. It was the pair -- 本日の目標達成 over
            this line as its caption -- until the owner's call of
            2026-09-21: an end-of-run panel is not a place, and a pair
            names a place (DESIGN.md, the third standing exception).
            The caption is the name now, at the name's own rung. */}
        <h2 className="quiz-done__name">{t.paceDoneTitle}</h2>
        {/* The day's count as a figure -- the numeral, the target as its
            unit, the caps label beneath -- rather than buried mid-sentence
            ("14 of 10 new items learned today"), where nobody found it. */}
        <p className="quiz-done__figure">
          <span className="quiz-done__count">{pace.newToday}</span>
          <span className="quiz-done__of" aria-hidden="true">/ {pace.target}</span>
        </p>
        <p className="quiz-done__label">
          <span className="sr-only">{t.paceDoneOf(pace.target)} </span>
          {t.paceDoneLabel}
        </p>
        <p className="quiz-done__sub">{t.paceDoneBody}</p>
        <div className="quiz-done__foot">
          {/* The quiet offer over the one filled action -- the ride's own
              order. Arrival is the plan, so the way out is the action and
              the extra train is the ghost above it: a default, never a
              lock. (It carried 臨時列車 under its label; same call as
              above.) */}
          <button onClick={() => { playClick(); onExtra() }} className="btn-depart btn-depart--ghost quiz-done__extra">
            <span className="btn-depart__jp">{t.paceExtraTrain}</span>
          </button>
          {thenButton}
          <button onClick={back} className="btn-primary quiz-done__back" aria-keyshortcuts={desk ? 'Enter' : undefined}>
            <ChevronIcon direction="left" size={14} /> {t.backToMenu}{enterCap}
          </button>
        </div>
        <EnterKey onEnter={back} />
      </div>
    )
  }

  return (
    <div className="quiz-done">
      <span className="quiz-done__mark" aria-hidden="true"><CheckIcon size={26} /></span>
      <p className="quiz-done__msg">{t.quizComplete}</p>
      <div className="quiz-done__foot">
        {thenButton}
        <button onClick={back} className="btn-primary quiz-done__back" aria-keyshortcuts={desk ? 'Enter' : undefined}>
          <ChevronIcon direction="left" size={14} /> {t.backToMenu}{enterCap}
        </button>
      </div>
      <EnterKey onEnter={back} />
    </div>
  )
}

// Loading now lives in ./Loading (imported above) — re-exported here
// too for backward compatibility, since some screens still import it
// from QuizComponents. This used to be a second copy of the exact
// same markup living in both files; keeping one source of truth means
// a future tweak to the loading ring can't drift out of sync between
// the two.
export { Loading }

// ── Deck progress (à apprendre / en cours / maîtrisé) ─────
function deckSegments(stats, t) {
  const { new: toLearn, learning, mastered } = stats
  // `color` paints the bar segment and stays at full strength -- it is a
  // fill. `ink` is the same state colour used as the legend's FIGURE, so
  // it follows R4-2 and mixes toward the paper ink where it needs to:
  // --state-learning measures 2.99:1 raw and --state-mastered 4.35:1,
  // both under the floor, while --state-new is already light enough to
  // stand on its own. Per Study.dc.html, which mixes exactly these two.
  return [
    { key: 'new',      value: toLearn,  color: 'var(--state-new)',
      ink: 'var(--state-new)', label: t.progressNew },
    { key: 'learning', value: learning, color: 'var(--state-learning)',
      ink: 'color-mix(in srgb, var(--state-learning) 65%, var(--text-primary))',
      label: t.progressLearning },
    { key: 'mastered', value: mastered, color: 'var(--state-mastered)',
      ink: 'color-mix(in srgb, var(--state-mastered) 65%, var(--text-primary))',
      label: t.progressMastered },
  ]
}

// The run's own hairline, for a run that has a length but no deck to
// split it by (Today's mixed queue): the share cleared, in one ink.
// Drawn nowhere under the phone's run console (plan 174), nor on the
// desk, whose head draws the run's line itself (RunHead, plan 370).
export function RunHairline({ pct, color }) {
  const metered = useContext(RunConsoleContext)
  const panels = useContext(RunPanelsContext)
  if (metered || panels) return null
  return (
    <div className="deck-progress" aria-hidden="true">
      <div className="deck-progress__bar">
        <div className="deck-progress__segment" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  )
}

export function DeckProgress({ stats }) {
  const { t } = useLang()
  // Under a phone's run console the meter is the run's progress (plan
  // 174): the hairline would say it twice. So would the desk's head.
  const metered = useContext(RunConsoleContext)
  const panels = useContext(RunPanelsContext)
  if (metered || panels || !stats || !stats.total) return null
  const { total } = stats

  return (
    <div className="deck-progress">
      <div className="deck-progress__bar">
        {deckSegments(stats, t).map(s => (
          s.value > 0 && (
            <div
              key={s.key}
              className="deck-progress__segment"
              style={{ width: `${(s.value / total) * 100}%`, background: s.color }}
            />
          )
        ))}
      </div>
      <DeckLegend stats={stats} />
    </div>
  )
}

// The legend on its own (plan 126): the desk's session panel prints it
// beside the run's figures, where the hairline under the head no longer
// does; the phone's hairline never printed it.
export function DeckLegend({ stats }) {
  const { t } = useLang()
  if (!stats || !stats.total) return null
  return (
    <div className="deck-progress__legend">
      {deckSegments(stats, t).map(s => (
        // Study.dc.html: the figure carries the colour and the weight,
        // the word stays in the dim register. No dot -- the coloured
        // figure IS the key -- and no /total, which repeated the same
        // denominator three times for no reader who needed it.
        <span key={s.key} className="deck-progress__legend-item">
          <span className="deck-progress__legend-figure" style={{ color: s.ink }}>{s.value}</span>
          {' '}{s.label}
        </span>
      ))}
    </div>
  )
}

// Readings display now lives in ./Readings (imported above) —
// re-exported here too for backward compatibility, since other
// screens still import Readings/ReadingGroup from QuizComponents.
export { Readings, ReadingGroup }

// ── Meaning display ────────────────────────────────────────
// A card's `meaning` field is several synonymous glosses packed into
// one string. Rather than showing them all at the same weight, the
// first one — the primary meaning — is rendered larger and
// highlighted; the rest sit below it as smaller, muted secondary
// meanings.
//
// Splitting is delegated to glossParts (see gloss.jsx). This used to
// split on /[,;]/ directly, which got the common case right but broke
// on the two things that helper exists to handle: a gloss carrying its
// own comma inside a qualifier ("to take (seat, position)" came out as
// the two fragments "to take (seat" and "position)"), and the leading
// JMdict code groups some deck entries still carry ("(v5r,vi) to
// relieve" led with a bare "(v5r" as the headline meaning). It also
// now shares the dictionary's sentence-casing, so the same word reads
// the same way in a quiz as it does in its dictionary entry.
// Content-fitted sizing for the reveal, using the SAME thresholds
// GrammarRule has been improvising alone (GrammarPieces.jsx:18): a short
// answer is a headline, a long one still fits. Chosen from side-by-side
// specimens judged on real cards -- the answer face had never been
// specified and had grown eleven type sizes, of which this is now the
// only one. Emitted as a variable so the sizing decision stays in CSS.
function fitSize(text) {
  const n = (text || '').length
  return n <= 6 ? '2.5rem' : n <= 14 ? '1.7rem' : n <= 30 ? '1.25rem' : '1.12rem'
}

// `color` has NO default on purpose. It used to default to --accent3,
// which meant --meaning-color was always set and the stylesheet's own
// default could never apply -- removing the call sites' colour props
// changed nothing on screen until this went too. Left undefined, the
// variable is simply not emitted and .meaning-display__primary falls
// back to the ambient ink, which is the reveal's decided treatment.
// Pass a colour only where the answer genuinely needs to be graded
// (right/wrong), never to decorate it.
export function MeaningDisplay({ meaning, size = 28, color, center = true }) {
  const [primary, ...rest] = glossParts(meaning)
  if (!primary) return null

  const style = {
    '--meaning-size': `${size}px`,
    '--meaning-fit': fitSize(primary),
  }
  if (color) style['--meaning-color'] = color

  return (
    <div className={`meaning-display${center ? ' meaning-display--center' : ''}`} style={style}>
      <div className="meaning-display__primary">{primary}</div>
      {rest.length > 0 && (
        <div className="meaning-display__secondary">{rest.join(' · ')}</div>
      )}
    </div>
  )
}

// How many readings of each register a study card prints. Five is
// what fits the reveal at a glance without wrapping past two rows at
// the card's width; the rest live in the dictionary card.
const READINGS_ON_CARD = 5

// ── Inline reveal panel ──────────────────────────────────
// Single-box layout: main content on one side, readings on the other,
// no divider line. Used when the "answer" is already conveyed some
// other way (e.g. the highlighted MCQ choice) so we don't repeat it —
// `main` is just whatever should sit next to the readings, decided by
// the caller (unchanged prompt for QCM, swapped-to-answer for
// Flashcard).
//
// `stacked` puts the panel BELOW `main` instead of beside it — Vocab's
// meaning can run two lines (primary + secondary gloss, see
// MeaningDisplay), and a single reading sitting to the right ends up
// pinned to the primary line's height, visually orphaned from the
// secondary line under it. Kanji's on'yomi/kun'yomi block is often
// wider than it is tall, so it keeps the side-by-side default.
//
// `glyph` (a kanji card's character, with the `session` to look it up
// under) makes each register's name a door onto ReadingsHelp, the
// sheet that says what on'yomi and kun'yomi are (plan 276). Only once
// the panel is open: a closed one is still in the DOM, and a door the
// keyboard could reach there would be a way into the answer.
export function InlineReveal({ main, kana, t, gap = 24, revealed = true, isLarge = false, stacked = false, shares, glyph, session }) {
  const [show, setShow] = useState(false)
  const [help, setHelp] = useState(false)
  const explain = glyph && show
    ? () => { countUse('readings', 'open'); setHelp(true) }
    : undefined

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- not an id-keyed reset: `show` is a two-phase CSS-transition trigger (mount closed, then flip open one frame later so the transition actually plays), which needs the rAF subscription below regardless.
    if (!revealed) { setShow(false); return }
    // Mount hidden, then flip open on the next frame — flipping straight
    // to open on mount would skip the transition entirely.
    const id = requestAnimationFrame(() => setShow(true))
    return () => cancelAnimationFrame(id)
  }, [revealed])

  return (
    <div
      className={`inline-reveal${stacked ? ' inline-reveal--stacked' : ''}`}
      style={{ '--reveal-gap': `${gap}px` }}
    >
      {/* Capped width + wrapping keeps long meanings (e.g. multi-clause
          definitions) from stretching the row and shoving the readings
          off to the side. */}
      <div className="inline-reveal__main">{main}</div>
      {kana && (
        // Kept mounted at all times (width/opacity 0 when not revealed)
        // so opening it is a transition, not a pop-in — this is what
        // makes `main` visibly slide left as the space opens up.
        // Capped width forces long reading lists (kanji with many
        // on'yomi/kun'yomi) to wrap into a compact, centered block
        // instead of spilling out in one long left-aligned line.
        <div className={`inline-reveal__panel${show ? ' inline-reveal__panel--open' : ''}`}>
          {/* Fixed-width inner wrapper: the readings' flex-wrap layout
              is computed once against this stable width, then the
              outer panel just clips/reveals more of it as its
              max-width animates open. Without this, the readings
              re-wrap at every intermediate width during the
              transition, visibly jumping between layouts whenever
              there's more than one on'yomi/kun'yomi reading. */}
          <div className="inline-reveal__panel-inner">
            {shares?.total > 0 ? (
              <ReadingShares
                kana={kana}
                shares={shares}
                onLabel={t.readingsOnName}
                kunLabel={t.readingsKunName}
                isLarge={isLarge}
                moreLabel={t.readingsMore}
                onExplain={explain}
                kanji={glyph}
              />
            ) : (
            <Readings
              kana={kana}
              onLabel={t.readingsOnName}
              kunLabel={t.readingsKunName}
              size={25}
              center
              isLarge={isLarge}
              /* A study card is a glance, not a reference: a common
                 kanji has a dozen kun readings and printing them all
                 buries the five that teach it. The dictionary card,
                 one tap away on this same flashcard, still prints the
                 lot — see domain/readingPick. */
              limit={READINGS_ON_CARD}
              moreLabel={t.readingsMore}
              onExplain={explain}
              kanji={glyph}
            />
            )}
          </div>
        </div>
      )}
      {glyph && (
        // A portal's click still bubbles through the React tree, and
        // the scrim's would reach the Flashcard and turn the card: the
        // close is the sheet's, as RevealActions' own sheet's is.
        <ReadingsHelp open={help} onClose={e => { e?.stopPropagation?.(); setHelp(false) }}
                      kanji={glyph} kana={kana} shares={shares} session={session} />
      )}
    </div>
  )
}

// ── Reveal actions (dictionary lookup + replay sound) ──────
// The pair of secondary actions that show up once an answer is
// revealed: jump to the full dictionary entry, and replay its
// pronunciation. Pulled out of Flashcard so MCQ/write modes — which
// have their own reveal moment but aren't a Flashcard — can drop the
// exact same row in after they show the answer, instead of a second
// copy of this logic drifting out of sync.
//
// Both actions are opt-in and independent:
//  - dictionary lookup needs dictTerm + dictCategory + session, and
//    dictKana where the caller has it (a vocab card always does): a
//    surface alone cannot say WHICH 工場 was meant, and the lookup used
//    to open the wrong entry for ~1.5% of words. See useDictionaryLookup.
//    dictId is the other way in and stands in for dictTerm: a grammar
//    point is looked up by its card id alone, never by its pattern (a
//    pattern embeds ／ and 〜 — see routes/dictionary.py's note on why
//    the id travels as a query parameter). A caller passing dictId
//    passes no dictTerm, so nothing is spoken for it either.
//  - replay-sound needs either an explicit onReplaySound callback
//    (e.g. a screen's own playKana/speakJapanese with the right
//    argument) or, failing that, falls back to speaking `sound` (or
//    dictTerm if `sound` isn't given) via the browser's own TTS.
// A caller that wires up neither renders nothing at all.
//
// Icon-only, pinned to the card's top-left corner (see .reveal-actions
// in index.css) — the caller is expected to render this as a child of
// a `position: relative` card (PromptCard/.flashcard), not out in the
// surrounding page flow.
export function RevealActions({ t, revealed, resetKey, dictTerm, dictKana, dictCategory, dictId, dictLabel, session, sound, onReplaySound, lesson, breakdown, onAsk }) {
  // Same as Flashcard's own reset — a caller reusing this across cards
  // (passing the card's id as resetKey) shouldn't carry a dictionary
  // sheet left open from the previous card into the next. Handled by
  // remounting the actual stateful part on `resetKey` rather than an
  // effect, so `showDictionary` starts fresh for free.
  return (
    <RevealActionsPanel
      key={resetKey}
      t={t}
      revealed={revealed}
      dictTerm={dictTerm}
      dictKana={dictKana}
      dictCategory={dictCategory}
      dictId={dictId}
      dictLabel={dictLabel}
      session={session}
      sound={sound}
      onReplaySound={onReplaySound}
      lesson={lesson}
      breakdown={breakdown}
      onAsk={onAsk}
    />
  )
}

function RevealActionsPanel({ t, revealed, dictTerm, dictKana, dictCategory, dictId, dictLabel, session, sound, onReplaySound, lesson, breakdown, onAsk }) {
  const [showDictionary, setShowDictionary] = useState(false)
  const [showBreakdown, setShowBreakdown] = useState(false)
  // On the desk, inside a run with a side column (plan 114), the entry
  // is docked beside the card the moment the card is revealed, and the
  // 🔍 that would open the same entry in a sheet is not offered. The
  // panel remounts per card (`resetKey`), so its cleanup takes the last
  // card's entry down.
  const docked = useContext(EntryDockContext)
  // The first ride waits on the sheet (plan 133, ./lookupWatch).
  const watch = useContext(LookupWatchContext)

  const speakText = sound ?? dictTerm
  const canLookUp = revealed && (dictTerm || dictId) && dictCategory && session
  const canPlaySound = revealed && (onReplaySound || speakText)

  const card = useContext(RunCardContext)
  const head = headOf(card, dictCategory)
  const dockNow = docked && Boolean(canLookUp)
  useEffect(() => {
    if (!dockNow) return
    // `label` is what the run's misses print for an entry reached by id
    // alone (a grammar point's pattern; plan 123). `head` is the answer in
    // the card's own words (plan 370), so the page beside it opens on it
    // and never waits for the dictionary to say what the word means.
    const token = publishEntry({ term: dictTerm, kana: dictKana, category: dictCategory, id: dictId, label: dictLabel, head, session })
    return () => withdrawEntry(token)
  }, [dockNow, dictTerm, dictKana, dictCategory, dictId, dictLabel, head, session])

  // Stable so DictionaryLookupSheet's useDialog doesn't re-run its
  // focus-on-open effect (and steal focus) on every render of this
  // panel while the sheet is open. Declared before the early return
  // below so hook order stays fixed across renders.
  const closeDictionary = useCallback((e) => {
    e?.stopPropagation?.()
    setShowDictionary(false)
    watch?.(false)
  }, [watch])

  // A written grammar card's lesson (decks.py's `lesson`): it names no
  // catalogue point, so there is no entry to look up or dock -- the
  // door opens the lesson itself, in the sheet a point's lesson opens
  // in, on the desk too.
  const canLesson = revealed && Boolean(lesson)

  // A card that says a sentence (`breakdown`: the sentence and its
  // translation) opens it taken apart, in a sheet (BreakdownSheet).
  const canBreakDown = revealed && Boolean(breakdown?.sentence) && Boolean(session)
  const closeBreakdown = useCallback((e) => {
    e?.stopPropagation?.()
    setShowBreakdown(false)
  }, [])

  // The asking's door (plan 340), for a card with no room for the button:
  // `onAsk` is given only where the question is open.
  const canAsk = revealed && Boolean(onAsk)

  if (!canLookUp && !canPlaySound && !canLesson && !canBreakDown && !canAsk) return null

  function openBreakdown(e) {
    e?.stopPropagation?.()
    playClick()
    setShowBreakdown(true)
  }

  function openDictionary(e) {
    e?.stopPropagation?.()
    playClick()
    setShowDictionary(true)
    watch?.(true)
  }

  function replaySound(e) {
    e?.stopPropagation?.()
    if (onReplaySound) onReplaySound()
    else speakJapanese(speakText, { own: true })
  }

  return (
    <>
      <div className="reveal-actions">
        {canPlaySound && (
          <button
            type="button"
            onClick={replaySound}
            className="reveal-action-btn"
            title={t.listen}
            aria-label={t.listen}
          >
            <SpeakIcon />
          </button>
        )}
        {canLesson && (
          <button
            type="button"
            onClick={openDictionary}
            className="reveal-action-btn"
            title={t.glLesson}
            aria-label={t.glLesson}
          >
            <BooksIcon />
          </button>
        )}
        {canBreakDown && (
          <button
            type="button"
            onClick={openBreakdown}
            className="reveal-action-btn"
            title={t.breakdownSentence}
            aria-label={t.breakdownSentence}
          >
            <TextLinesIcon />
          </button>
        )}
        {canAsk && (
          <button
            type="button"
            onClick={e => { e.stopPropagation(); playClick(); onAsk() }}
            className="reveal-action-btn reveal-action-btn__ask"
            title={t.askOpen}
            aria-label={t.askOpen}
            aria-haspopup="dialog"
            lang="ja"
          >
            問
          </button>
        )}
        {canLookUp && !docked && (
          <button
            type="button"
            onClick={openDictionary}
            className="reveal-action-btn"
            title={t.openDictionary}
            aria-label={t.openDictionary}
            data-guide="card.lookup"
          >
            {/* No className, deliberately. This glyph used to carry
                `dict-index-bar__icon`, baked into SearchIcon itself,
                whose `color: var(--text-secondary)` overrode the
                button's own colour -- so alone among the reveal
                actions it stayed muted and did NOT turn accent on
                hover the way the SpeakIcon above it does. Inheriting
                is the fix, not an oversight. Size is unchanged:
                `.reveal-action-btn svg` sets 15px, and a CSS rule
                beats the width/height attribute. */}
            <SearchIcon />
          </button>
        )}
      </div>

      {showBreakdown && canBreakDown && (
        <BreakdownSheet sentence={breakdown.sentence} translation={breakdown.translation} session={session} onClose={closeBreakdown} />
      )}
      {showDictionary && lesson && (
        <GrammarLessonSheet id={lesson.raw_id} initial={lesson} session={session} onClose={closeDictionary} />
      )}
      {showDictionary && !lesson && (
        <DictionaryLookupSheet
          term={dictTerm}
          kana={dictKana}
          category={dictCategory}
          id={dictId}
          session={session}
          onClose={closeDictionary}
        />
      )}
    </>
  )
}

// ── 見開き — an opened card's two pages, on the desk (plan 370) ──
// Turned, a card of the desk's frame opens: at the left the word itself
// with its reading, whichever way round it was asked, and at the right what
// it means, over its entry. So the page beside the card starts on the
// card's own gloss (`headOf`, in the learner's language, there on the frame
// the card turns), and the card keeps the Japanese (`pageOf`). A card whose
// answer is neither of the two (a kanji's radical, a word's reading, a
// grammar point) keeps the back it has on a phone.
function headOf(card, category) {
  if (!card) return null
  if (category === 'vocab' || category === 'kanji') return card.meaning || null
  if (category === 'hiragana' || category === 'katakana') return card.romaji || null
  return null
}

function pageOf(card, category, { t, session }) {
  if (!headOf(card, category)) return null
  const { isRadical, isWordReading } = cardShape(card)
  if (isRadical || isWordReading) return null
  if (category === 'vocab') {
    const word = wordForm(card)
    const own = card.furigana?.length ? card.furigana : card.hints?.[HINTS.FURIGANA]
    const parts = own?.length ? own : [{ text: word, reading: card.kanji && card.kana !== word ? card.kana : null }]
    return <FuriganaWord parts={parts} size={104} answer />
  }
  if (category === 'kanji') {
    return (
      <InlineReveal
        t={t} stacked isLarge kana={card.kana} shares={card.reading_shares} glyph={card.kanji} session={session}
        main={<CharDisplay char={card.kanji} variant="glyph" />}
      />
    )
  }
  return <CharDisplay char={card.kana} variant="glyph" />
}

// ── Flashcard (click anywhere to reveal, then flip freely) ─
// Owns its own reveal/face state so the card behaves like a physical
// flashcard: the first click reveals the back (and fires `onReveal`
// once, e.g. so the parent can log the card as "seen"); every click
// after that just flips between front and back at will, with no extra
// prop wiring needed from the parent.
//
//   <Flashcard
//     front={<CharDisplay char={char} />}
//     back={<RevealPanel left={meaning} kana={kana} t={t} />}
//     onReveal={() => markSeen(cardId)}
//     resetKey={cardId}
//     t={t}
//   />
//
// dictTerm/dictCategory/session/sound/onReplaySound are all opt-in —
// see RevealActions above — and pass straight through to it.
export function Flashcard({ front, back, onReveal, t, resetKey, dictTerm, dictKana, dictCategory, dictId, dictLabel, session, sound, onReplaySound, lesson, breakdown, onAsk }) {
  // When the caller moves on to a new card (e.g. passes the card's id
  // as resetKey), snap back to the unrevealed front instead of
  // carrying over the previous card's flip state — done by remounting
  // the actual stateful card on `resetKey` rather than an effect, so
  // `revealed`/`showingBack`/`flips` all start fresh for free.
  return (
    <FlashcardFace
      key={resetKey}
      front={front}
      back={back}
      onReveal={onReveal}
      t={t}
      resetKey={resetKey}
      dictTerm={dictTerm}
      dictKana={dictKana}
      dictCategory={dictCategory}
      dictId={dictId}
      dictLabel={dictLabel}
      session={session}
      sound={sound}
      onReplaySound={onReplaySound}
      lesson={lesson}
      breakdown={breakdown}
      onAsk={onAsk}
    />
  )
}

function FlashcardFace({ front, back, onReveal, t, resetKey, dictTerm, dictKana, dictCategory, dictId, dictLabel, session, sound, onReplaySound, lesson, breakdown, onAsk }) {
  const desk = useDesk()
  // The desk's frame (plan 370): the turn is a key in its foot, and the
  // turned card is the left of two pages where its entry docks at the right.
  const panels = useContext(RunPanelsContext)
  const foot = useContext(RunFootContext)
  const card = useContext(RunCardContext)
  const docks = useContext(EntryDockContext) && Boolean((dictTerm || dictId) && dictCategory && session)
  const page = panels && docks ? pageOf(card, dictCategory, { t, session }) : null
  // `revealed` — has this card been shown at least once. Permanent
  // for the card's lifetime: it's what unlocks the dictionary lookup/
  // sound-replay row below and fires `onReveal` (once), same as
  // before.
  // `showingBack` — which face is on top right now. Separate from
  // `revealed` on purpose: collapsing them into one flag is what made
  // the reveal one-way (see the retired comment this replaces) — once
  // `revealed` flipped true, there was no remaining state left to say
  // "but show the front again".
  const [revealed, setRevealed]       = useState(false)
  const [showingBack, setShowingBack] = useState(false)
  // How many times this card has been turned over. Drives the face
  // animation below: it has to be a counter rather than `showingBack`
  // because React reconciles two <div>s of the same type without
  // remounting, and a CSS animation only replays on a fresh element.
  // Starting at 0 also keeps the very first paint still — the card is
  // already animating in from CardTransition at that moment, and two
  // entrance animations at once read as a stutter.
  const [flips, setFlips]             = useState(0)

  // First tap reveals the back and fires onReveal once (so the parent
  // can start the rating flow / log the card as seen). Every tap
  // after that just flips between front and back at will — there's no
  // "settle on the answer" point anymore, since re-checking the front
  // after seeing the back is a completely normal thing to want mid-review.
  const handleClick = () => {
    playFlip()
    setFlips(n => n + 1)
    if (!revealed) {
      setRevealed(true)
      setShowingBack(true)
      onReveal?.()
    } else {
      setShowingBack(s => !s)
    }
  }

  // Keyboard reveal/flip: spacebar, plus ZQSD — the AZERTY keyboard's
  // equivalent home-row of WASD — so a French keyboard gets a
  // natural one-handed shortcut instead of reaching for the mouse.
  //
  // The key calls the LATEST handleClick, read through a ref. Bound
  // once and left alone, the listener kept the onReveal of the render
  // this card mounted in — and a card mounts in the render right after
  // the last one was rated, while the run's `answered` is still that
  // card's `true` (its reset is an effect, one render later). Space
  // then turned the card and the run's onReveal bailed on the stale
  // flag: no rating bar, and a click only flips a revealed card, so
  // the run was stuck. A click never was, being bound every render.
  // Held by Flashcard.keys.browser.test.jsx.
  const clickRef = useRef(handleClick)
  useEffect(() => { clickRef.current = handleClick })

  // 好み (plan 349): a learner who asked for it sees the card turn by
  // itself once its seconds are up, as if tapped. The clock runs while
  // the card is on screen and nothing is over it: a hidden tab or an
  // open sheet holds the turn until the learner is back, a second at a
  // time. A card turned by hand first is left alone.
  const { auto_reveal: autoSeconds } = useStudyPrefs()
  useEffect(() => {
    if (!autoSeconds || revealed) return undefined
    let timer = setTimeout(function turn() {
      if (document.visibilityState !== 'visible' || dialogOpen()) {
        timer = setTimeout(turn, 1000)
        return
      }
      clickRef.current()
    }, autoSeconds * 1000)
    return () => clearTimeout(timer)
  }, [autoSeconds, revealed])
  useEffect(() => {
    const handler = e => {
      if (!runKey(e)) return
      const key = e.key.toLowerCase()
      // A control focused in the run's side (a word row in the docked
      // entry, a miss) keeps its own Space: it opens, and the card
      // stays as it is (plan 123).
      if (key === ' ' && /^(BUTTON|A)$/.test(e.target?.tagName ?? '') && e.target.closest('.desk-run__side')) return
      if (key === ' ' || ['z', 'q', 's', 'd'].includes(key)) {
        e.preventDefault()
        clickRef.current()
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  // 机 (plan 123): a drag that selects a word on the card ends in a
  // click, and that click turned the card -- remounting the face and
  // the selection with it, so nothing on a card could be copied. On the
  // desk a click that leaves text selected inside the card is a
  // selection, not a turn. (A double-click's first click still turns
  // it: telling the two apart would delay every turn.)
  const onCardClick = desk
    ? e => {
      const picked = window.getSelection?.()
      if (picked && !picked.isCollapsed && e.currentTarget.contains(picked.anchorNode)) return
      handleClick()
    }
    : handleClick

  return (
    <div onClick={onCardClick} className="flashcard">
      <RevealActions
        t={t}
        revealed={revealed}
        resetKey={resetKey}
        dictTerm={dictTerm}
        dictKana={dictKana}
        dictCategory={dictCategory}
        dictId={dictId}
      dictLabel={dictLabel}
        session={session}
        sound={sound}
        onReplaySound={onReplaySound}
        lesson={lesson}
        breakdown={breakdown}
        onAsk={onAsk}
      />
      {/* Keyed on the flip count so each turn mounts a fresh element and
          the face animation actually replays — see `flips` above. */}
      <div key={flips} className={`flashcard__face${flips > 0 ? ' flashcard__face--turned' : ''}`}>
        {showingBack ? page ?? back : front}
      </div>
      {/* A phone is tapped; a desk has a keyboard, so there the hint
          names the key (plan 113), and in the frame the turn is a key of
          its own under the card. */}
      {!panels && (
        <div className="flashcard__hint">
          {!revealed && (desk
            ? <><kbd className="desk-kbd">{t.keySpace}</kbd> {t.revealByKey}</>
            : t.tapToReveal)}
        </div>
      )}
      {foot && !revealed && createPortal(
        // A portal's click bubbles through the tree it was made in, and the
        // card under it would turn twice.
        <button type="button" className="desk-flip" onClick={e => { e.stopPropagation(); handleClick() }} aria-keyshortcuts="Space">
          {t.runTurn} <kbd className="desk-kbd" aria-hidden="true">{t.keySpace}</kbd>
        </button>,
        foot,
      )}
    </div>
  )
}

// ── Question type badge ─────────────────────────────────────────
export function QuestionTypeBadge({ type }) {
  const { t } = useLang()

  const TYPES = {
    comprehension: { label: t.questionTypeComprehension, variant: 'comprehension' },
    vocabulary:    { label: t.questionTypeVocabulary,       variant: 'vocabulary' },
    grammar:       { label: t.questionTypeGrammar,             variant: 'grammar' },
    inference:     { label: t.questionTypeInference,         variant: 'inference' },
  }

  const { label, variant } = TYPES[type] ?? { label: type, variant: 'default' }

  return (
    <span className={`type-badge type-badge--${variant}`}>
      {label}
    </span>
  )
}