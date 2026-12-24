import { useState, useEffect, useCallback, useRef } from 'react'
import { useParams, Navigate } from 'react-router-dom'
import { apiFetch, apiJson } from '../lib/api'
import { postReview as sendReview, staleCards } from '../lib/reviews'
import { useLang } from '../LangContext'
import RatingBar from '../components/study/RatingBar'
import {
  MCQGrid, DoneMessage, DeckProgress,
  Flashcard, MeaningDisplay, RevealActions,
} from '../components/study/QuizComponents'
import { usePace } from '../components/study/usePace'
import {
  GrammarRule, GrammarPattern, GrammarStructure, GrammarChoice, GrammarAnswer,
  GrammarFillSentence,
} from '../components/study/GrammarPieces'
import { GrammarLessonSheet } from '../components/study/GrammarLesson'
import { GrammarGate } from '../components/study/GrammarGate'
import { TourRoute, TourLedger } from '../components/study/TourPanels'
import { useAsk } from '../hooks/useAsk'
import { useGrammarCardAsk } from '../hooks/useGrammarCardAsk'
import { AskEntry } from '../components/study/AskPage'
import { useAskPage } from '../hooks/useAskPage'
import { GrammarWrite } from '../components/study/GrammarWork'
import { BuildEntry, GrammarChoose, GrammarConstruire, GrammarTiles, PointLine } from '../components/study/GrammarPlate'
import { useBuild } from '../hooks/useBuild'
import { cardShape, choiceAnswer } from '../domain/cardShape'
import { useRevealSpeech } from '../hooks/useRevealSpeech'
import { formatGlossLine, GlossList } from '../components/study/gloss'
import { ExampleSentence } from '../components/dictionary/ExampleSentence'
import { Loading } from '../components/ui/Loading'
import { StudyStage } from '../components/study/StudyStage'
import { useRunExit } from '../hooks/useRunExit'
import { SessionPanel } from '../components/study/SessionPanel'
import { CardPanel } from '../components/study/CardPanel'
import { SideLookup } from '../components/analysis/SideLookup'
import { useDesk } from '../hooks/useDesk'
import { CardTransition } from '../components/study/CardTransition'
import { useReviewGates } from '../hooks/useReviewGates'
import PromptCard from '../components/study/PromptCard'
import SessionError from '../components/study/SessionError'
import ReviewDeck from '../components/study/ReviewDeck'
import {
  MODES as STUDY_MODES, HINTS, FAST_REVIEW, modeLabel,
} from '../domain/studyModes'
import HintBar from '../components/study/HintBar'
import SpeakToggle from '../components/study/SpeakToggle'
import { joinRuns } from '../domain/rubyRuns'
import { ChevronIcon } from '../components/ui/Icons'
import { useCardSession, sessionKey, IDLE_KEY } from '../hooks/useCardSession'

// ── 文法 — the run (plan 071; plan 087) ───────────────────────
// /learn/grammar/:level/:mode on the stage frame. The level and the
// mode are the path — the station and the platforms
// (screens/GrammarScreen.jsx) are the screens before it, and
// ‹ Grammar is the way back. See KanaRun.jsx for the shape every run
// shares.
//
// Plan 087 adds three things. THE GATE: a card the learner has never
// met arrives carrying its lesson, and the lesson is shown first, in
// the card's place, with one button to board — a point is read once
// before it is drilled, exactly as a radical is (RadicalLesson). Seen
// is a flag on the queued card itself (updateCurrent persists it into
// the session mirror), so a reload does not re-gate and the flag goes
// when the card does; a re-served card arrives `learning` and never
// gates again. THE DOOR: the point's dictionary entry, one tap from
// every card once it is revealed — the same corner magnifier kanji,
// kana and vocab carry (RevealActions), looked up by the card's id
// because a pattern is not a searchable term. It replaces the head's
// own "Lesson" ghost: the entry prints that same lesson and rather
// more besides, and a door that was open BEFORE the answer was a way
// to read the answer off the card. THE CONTRAST DRILL: the pattern
// blanked out of one of its sentences and its rivals as the choices,
// always on — the choices are the exercise, not a hint.

export default function GrammarRun({ session }) {
  const { t, lang } = useLang()
  const { level, mode } = useParams()

  const reviewing = mode === FAST_REVIEW
  const valid = Boolean(level) && (reviewing || STUDY_MODES[mode]?.source === 'grammar')
  const platforms = `/learn/grammar/${level}`
  const leave = useRunExit(platforms)

  const [answered, setAnswered]     = useState(false)
  const [selected, setSelected]     = useState(null)
  const [showRating, setShowRating] = useState(false)
  const [showEx, setShowEx]         = useState(false)
  // Hints switched on for the card in hand, reset per card -- reaching for
  // the options on one hard rule should not turn the rest of the session
  // into multiple choice.
  const [activeHints, setActiveHints] = useState([])
  const [progress, setProgress]     = useState(null)
  const [reviewCards, setReviewCards] = useState([])
  const [reviewLoading, setReviewLoading] = useState(false)
  // The lesson sheet a compare row on the gate opens, by card id. The
  // card itself opens the dictionary entry instead (see pointId below).
  const [sheet, setSheet]           = useState(null)
  // 机 (plan 120): on the desk the run already has a column, so the
  // rival a compare row names opens there instead (SideLookup), beside
  // the lesson that named it. Kept with the card it was opened on, so
  // a later gated card never opens on it.
  const desk = useDesk()
  const [compared, setCompared]     = useState(null)
  const [tourView, setTourView]     = useState(null)
  // 問 in the tour (plan 204): a thread per stop, kept for the run.
  const asking = useAsk(session, 'grammar')
  const closeCompared = useCallback(() => setCompared(null), [])

  // One session per level+mode+language (see useCardSession): the
  // payload is localised server-side, distractors included, so a
  // language switch is a fresh queue rather than a re-translation.
  const storageKey = valid && !reviewing ? sessionKey('grammar', level, mode, lang) : IDLE_KEY

  const paceCtl = usePace(storageKey)
  const { capture: capturePace, query: paceQuery } = paceCtl

  const fetchBatch = useCallback(async (count, excludeIds, signal) => {
    if (!valid || reviewing) return []
    const data = capturePace(await apiJson(
      `/api/grammar/cards?level=${encodeURIComponent(level)}&mode=${mode}&lang=${lang}&count=${count}&exclude=${excludeIds.join(',')}${paceQuery}`,
      session,
      { signal },
    ))
    return data.cards ?? []
  }, [valid, reviewing, level, mode, lang, session, paceQuery, capturePace])

  // Read off each card rather than the run: on the ladder (plan 187e)
  // every card names the exercise it is asked in.
  const validateCard = useCallback(
    c => !cardShape(c).isContrast || Array.isArray(c.contrast?.choices),
    [],
  )

  // What the saved queue must not replay: cards answered since, here
  // or anywhere else (lib/reviews, staleCards).
  const checkCached = useCallback((cards, signal) => staleCards(session, cards, signal), [session])
  const { current: card, loading, done, error, retry, advance, updateCurrent } = useCardSession({
    storageKey,
    fetchBatch,
    batchSize: 10,
    mode,
    validateCard,
    checkCached,
  })

  // Every screen's rating flow: the lock, the gates the celebrations
  // open, and the advance once they all close. See hooks/useReviewGates.
  const gates = useReviewGates({ advance, sessionKey: storageKey })

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- id-keyed reset in shape, but `showRating`/`answered` are also set mid-flow elsewhere in this screen; moving this into a key-remounted child would need that mid-flow logic threaded back down too.
    setAnswered(false)
    setSelected(null)
    setShowRating(false)
    setShowEx(false)
    setActiveHints([])
  }, [card?.card_id])

  // Deck progress for the current level+mode, fetched independently
  // from the card so it never blocks card navigation.
  // Deck progress is asked again once a review has landed, never beside
  // it: asked as the POST leaves, the stats were often read before the
  // answer was written, and the bar lagged a card behind. `progressGen`
  // moves with the deck shown, so a reply for the deck left behind
  // (a level switched while it was on its way) is dropped.
  const progressGen = useRef(0)
  function loadProgress(lvl, m, gen = progressGen.current) {
    apiFetch(`/api/grammar/level-stats?level=${encodeURIComponent(lvl)}&mode=${m}`, session)
      .then(r => (r.ok ? r.json() : null))
      .then(data => { if (gen === progressGen.current) setProgress(data) })
      .catch(() => {})
  }
  useEffect(() => {
    progressGen.current += 1
    if (valid && !reviewing) loadProgress(level, mode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, mode])

  // The browse: the full set of already-studied cards, fetched once —
  // see ReviewDeck for why this doesn't go through useCardSession.
  useEffect(() => {
    if (!valid || !reviewing) return undefined
    let live = true
    // eslint-disable-next-line react-hooks/set-state-in-effect -- start-of-fetch state that must land with the fetch it announces; not an id-keyed reset.
    setReviewLoading(true)
    apiFetch(`/api/grammar/review-cards?level=${encodeURIComponent(level)}&lang=${lang}`, session)
      .then(r => r.json())
      .then(data => { if (live) setReviewCards(data.cards ?? []) })
      .catch(() => { if (live) setReviewCards([]) })
      .finally(() => { if (live) setReviewLoading(false) })
    return () => { live = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, reviewing, lang])

  function postReview(quality) {
    // The gates own the lock, so a review already in flight is refused
    // here rather than half-fired.
    if (!gates.review(card.review_preview?.[quality], {
      cardKey: card.card_id, quality,
    })) return

    setShowRating(false)
    const gen = progressGen.current

    // Fire-and-forget: this only has to persist the review.
    sendReview('/api/grammar/review', session, { card_id: card.card_id, mode, quality, prev_stage: card.stage })
      .catch(() => {})
      .finally(() => loadProgress(level, mode, gen))
  }

  function onMCQAnswer(choice) {
    if (answered) return
    setSelected(choice)
    setAnswered(true)
    setShowRating(true)
  }

  function onFlashcardReveal() {
    if (answered) return
    setAnswered(true)
    setShowRating(true)
  }

  // Construire's answer (plan 194): typed into the entry under the card,
  // shown in the card's hole as it is typed.
  const entry = useBuild(card && cardShape(card).isBuild ? card : null, { session, lang, onDone: onFlashcardReveal })
  // The card's sentence, said once the answer is out (unless the switch
  // beside the hints is off). The card's id is the reset's key above:
  // the next card is drawn under this one's reveal for a render.
  // The same sentence taken apart, from the reveal corner (BreakdownSheet),
  // and asked about once the card is answered (plan 340).
  const { sentence, breakdown, asking: cardAsking, target: cardAsk } = useGrammarCardAsk({
    session, card, entry, selected, answered, level,
  })
  useRevealSpeech(sentence, answered, card?.card_id)
  // 問 (plan 340): a button in the card on a phone, a door in its corner on
  // the desk, where the card has no height to spare for one.
  const askPage = useAskPage()
  const askDoor = desk && cardAsk.open ? askPage.show : null

  if (!valid) return <Navigate replace to={level ? platforms : '/learn/grammar'} />

  // ── Review (self-paced, ungraded browse of already-studied cards) ──
  if (reviewing) {
    return (
      <StudyStage
        color="var(--line-grammar)"
        onLeave={leave}
        leaveLabel={t.grammarTitle}
        where={`${t.grammarTitle} ${level}`}
        sub={t.modeReview}
      >
          <ReviewDeck
            foot={`${t.grammarTitle} ${level}`}
            cards={reviewCards}
            loading={reviewLoading}
            t={t}
            session={session}
            renderFront={c => (
              <div className="grammar-glyph" lang="ja">
                <GrammarPattern text={c.grammar} parts={c.grammar_furigana} />
              </div>
            )}
            renderBack={c => (
              <div>
                <div className="grammar-glyph" lang="ja">
                  <GrammarPattern text={c.grammar} parts={c.grammar_furigana} />
                </div>
                <div className="grammar-meaning"><GlossList meaning={c.meaning} /></div>
                {c.structure && (
                  <div className="review-grammar-explanation">
                    <GrammarPattern text={c.structure} parts={joinRuns(c.structure_furigana)} />
                  </div>
                )}
              </div>
            )}
            onExit={leave}
          />
      </StudyStage>
    )
  }

  const currentModeLabel = modeLabel(t, mode)
  // The card's own shape: the run's mode, or on the ladder (plan 187e)
  // the exercise the card's step asks.
  const { isFill, isContrast, isBuild, isWrite, step } = cardShape(card ?? { mode })
  // Study.dc.html's footer strip: the exercise in hand.
  const cardFoot = { left: level ? `${level} 文法` : '文法', right: modeLabel(t, card?.exercise ?? mode) }
  // b2f shows the meaning and asks for the rule; f2b is the other way up.
  const isB2F    = card?.direction === 'b2f'

  const cardHints = card?.hints ?? {}
  const availableHints = Object.keys(cardHints).filter(
    k => Array.isArray(cardHints[k]) && cardHints[k].length > 0,
  )
  const choicesOn   = activeHints.includes(HINTS.CHOICES) && Array.isArray(cardHints[HINTS.CHOICES])
  const sentencesOn = activeHints.includes(HINTS.SENTENCES) && Array.isArray(cardHints[HINTS.SENTENCES])
  // The choices are a hint here exactly as they are everywhere else —
  // fill_in used to force them on, which made it the one mode you could
  // not answer from memory, and made its indice_1 switch a control that
  // visibly did nothing. Naming the rule with no options is a perfectly
  // good free-recall question; the flip below is its reveal.
  const showChoices = choicesOn

  // One hint at a time. Grammar is the only source offering two
  // (choices and example sentences) and both at once put an MCQ list
  // AND a sentence list under the card, pushing the card itself off
  // the top of the screen. Switching one on switches the other off,
  // so reaching for a different kind of help is one tap, not two.
  function toggleHint(key) {
    setActiveHints(hs => (hs.includes(key) ? [] : [key]))
  }

  // The gate: a point whose tutorial is due, its lesson in hand, not yet
  // read. Once per POINT (plan 194): the server says so in `tutorial`; a
  // card queued before it said nothing, and is gated as it was then.
  const gated = Boolean(card && card.lesson && !card.lesson_seen
    && (card.tutorial ?? card.stage === 'new'))
  // A card that says its sentence once answered keeps the speak switch.
  const saysSentence = Boolean(card && !gated && (isFill || isContrast || isBuild || isWrite))
  // The lesson as the sheet and the gate print it: the card's own
  // identity over the embedded lesson.
  const lessonOf = c => c.lesson && ({
    ...c.lesson, raw_id: c.raw_id ?? c.card_id, level, pattern: c.grammar,
    structure: c.structure, meaning: c.meaning, stage: c.stage,
  })

  // What the card's magnifier opens: this point's dictionary entry, by
  // its card id. See lookup.js — a pattern embeds ／ and 〜, so the id
  // is what travels.
  const pointId = card && (card.raw_id ?? card.card_id)

  // The rival open in the side: only while its card is still at its gate.
  // 発見 on the desk (plan 187f): the tour's stops at the left, its plate
  // at the right.
  const touring = desk && gated && Boolean(card?.lesson?.tour)
  const comparing = desk && gated && compared?.card === card?.card_id
    ? { category: 'grammar', id: compared.id }
    : null

  // ── Quiz ──
  return (
    <StudyStage
      color="var(--line-grammar)"
      onLeave={leave}
      report={showRating && card ? { card } : null}
      menu={{ session, speaks: saysSentence }}
      leaveLabel={t.grammarTitle}
      where={`${t.grammarTitle} ${level}`}
      sub={currentModeLabel}
      // The speak-on-reveal switch, for a card that says a sentence: in
      // the head, as the sentence runs keep it, rather than in a row of
      // its own over a Choisir that has no hint to stand beside and no
      // height to spare on a short desk.
      aside={saysSentence ? <SpeakToggle variant="head" /> : undefined}
      toast={gates.xpToast}
      onToastDone={gates.toastDone}
      records
      progress={progress}
      panel={touring ? <TourRoute point={lessonOf(card)} view={tourView} ask={asking} /> : card ? <CardPanel card={card} /> : null}
      done={done}
      side={error && !card ? null : (
        <SideLookup lookup={comparing} onExit={closeCompared} session={session}>
          {touring ? <TourLedger point={lessonOf(card)} view={tourView} /> : <SessionPanel done={done} />}
        </SideLookup>
      )}
      sideLabel={t.dictionaryTitle}
    >
        <DeckProgress stats={progress} />
        {loading && <Loading />}
        {error && !card && <SessionError error={error} onRetry={retry} session={session} />}
        {done    && <DoneMessage onBack={leave} pace={paceCtl.pace}
          onExtra={paceCtl.pacedOut ? () => paceCtl.boardExtra(retry) : undefined} />}

        {card && !loading && gated && (
          <div className="gl-gate">
            <GrammarGate
              point={lessonOf(card)}
              session={session}
              onCompare={id => (desk ? setCompared({ card: card.card_id, id }) : setSheet(id))}
              onBoard={() => updateCurrent({ lesson_seen: true })}
              onLesson={() => setSheet(card.raw_id ?? card.card_id)}
              onView={setTourView}
              ask={asking}
            />
          </div>
        )}

        {card && !loading && !gated && (
          <>
            <HintBar available={availableHints} active={activeHints}
                     onToggle={toggleHint} disabled={gates.locked} session={session} />

            <CardTransition
              className="grammar-card-boost"
              cardKey={`${card.card_id}:${card.lesson_seen ? 1 : 0}`}
              stamp={gates.stamp}
              stage={card.stage}
              progress={card.progress ?? null}
              ladder={Boolean(card.step)}
              revealed={answered}
              onStampDone={gates.stampDone}
            >
              <PromptCard className="grammar-prompt" foot={cardFoot}>
                {/* The point's steps in the card's corner (plan 194);
                    Choisir and Construire draw their own. */}
                {step && !isContrast && !isBuild && <PointLine card={card} revealed={answered} t={t} />}
                {/* Every mode here is the same card with a different
                    front: a rule, a meaning, or a sentence. The flip is
                    the reveal in all three, and switching the choices on
                    replaces the flip rather than sitting beside it (two
                    reveal affordances on one card) — the same resolution
                    Kanji and Vocab use for their own indice_1. The
                    contrast drill has no flip at all: its choices are
                    the exercise, and the reveal is the answer chosen. */}
                {isBuild || isWrite ? (
                  <>
                    {isBuild
                      ? <GrammarConstruire key={card.card_id} card={card} answered={answered} entry={entry} />
                      : <GrammarWrite key={card.card_id} card={card} answered={answered} onDone={onFlashcardReveal} session={session} />}
                    {/* Construire turns its own card to the point (plan 194). */}
                    {answered && isWrite && <GrammarAnswer card={card} size={36} divided />}
                    <RevealActions
                      t={t} revealed={answered} resetKey={card.card_id}
                      breakdown={breakdown} onAsk={askDoor}
                      dictCategory="grammar" dictId={pointId} dictLabel={card.grammar} session={session} />
                  </>
                ) : isContrast ? (
                  <>
                    <GrammarChoose card={card} revealed={answered} selected={selected} t={t} />
                    <RevealActions
                      t={t} revealed={answered} resetKey={card.card_id}
                      breakdown={breakdown} onAsk={askDoor}
                      dictCategory="grammar" dictId={pointId} dictLabel={card.grammar} session={session} />
                  </>
                ) : !choicesOn ? (
                  <Flashcard
                    t={t}
                    resetKey={card.card_id}
                    onReveal={onFlashcardReveal}
                    front={
                      isFill
                        ? <GrammarFillSentence card={card} />
                        : isB2F
                          ? <MeaningDisplay meaning={card.meaning} size={34} />
                          : (
                            <>
                              <GrammarRule text={card.grammar} parts={card.grammar_furigana} size={52} />
                              <GrammarStructure text={card.structure} parts={card.structure_furigana} />
                            </>
                          )
                    }
                    back={
                      isFill
                        ? (
                          /* The sentence stays on the back, dimmed: the
                             answer is which rule is at work IN IT, and
                             reading the rule with the sentence gone
                             makes it a bare fact instead of an
                             observation about the sentence. */
                          <>
                            <GrammarFillSentence card={card} echo revealed />
                            <GrammarAnswer card={card} size={40} />
                          </>
                        )
                        : isB2F
                          ? (
                            <>
                              <GrammarRule text={card.grammar} parts={card.grammar_furigana} size={44} />
                              <GrammarStructure text={card.structure} parts={card.structure_furigana} />
                            </>
                          )
                          : <MeaningDisplay meaning={card.meaning} size={30} />
                    }
                    dictCategory="grammar"
                    dictId={pointId}
                    dictLabel={card.grammar}
                    session={session}
                    breakdown={breakdown} onAsk={askDoor}
                  />
                ) : (
                  /* Choices on — the prompt does NOT swap: the answer is
                     whichever MCQ row lights up below, not a second face
                     here. fill_in is the exception, because its own
                     prompt is the sentence and the rule named below is
                     worth seeing spelled out next to it. */
                  <>
                    {isFill
                      ? <GrammarFillSentence card={card} revealed={answered} />
                      : isB2F
                        ? <MeaningDisplay meaning={card.meaning} size={34} />
                        : (
                          <>
                            <GrammarRule text={card.grammar} parts={card.grammar_furigana} size={52} />
                            <GrammarStructure text={card.structure} parts={card.structure_furigana} />
                          </>
                        )}
                    {isFill && answered && <GrammarAnswer card={card} size={36} divided />}
                    <RevealActions
                      t={t} revealed={answered} resetKey={card.card_id}
                      breakdown={breakdown} onAsk={askDoor}
                      dictCategory="grammar" dictId={pointId} dictLabel={card.grammar} session={session} />
                  </>
                )}
                {/* 問 on a phone (plan 340), as the sentence runs have it: the
                    asking's page, from a button once the card is answered. */}
                <AskEntry ask={cardAsking} askKey={cardAsk.key} context={cardAsk.context} open={cardAsk.open} title={t.grammarTitle} control={askPage} launch={!desk} onDesk />
              </PromptCard>
            </CardTransition>

            {/* Choisir's forms as the mock exam's answer tiles (plan 194):
                docked under the thumb on a phone, where the rating bar
                comes up once one is taken. */}
            {isContrast && (desk || !answered) && (
              <GrammarTiles
                choices={card.contrast?.choices ?? []}
                correct={choiceAnswer(card)}
                readings={card.choices_furigana}
                selected={selected} answered={answered} onAnswer={onMCQAnswer} />
            )}

            {/* Construire's entry, under the card as the practice runs
                take theirs (plan 194). */}
            {isBuild && !answered && <BuildEntry entry={entry} t={t} />}

            {/* Options: meanings for a flashcard, rules for fill_in. */}
            {!isContrast && showChoices && (
              <MCQGrid
                choices={cardHints[HINTS.CHOICES] ?? []}
                correct={isFill || isB2F ? card.grammar : card.meaning}
                formatChoice={isFill || isB2F
                  ? p => <GrammarChoice text={p} readings={card.choices_furigana} />
                  : formatGlossLine}
                selected={selected} answered={answered} onAnswer={onMCQAnswer} />
            )}

            {/* indice_2 — example sentences, translation hidden until asked
                for. That reveal is the point of the hint, so it is a second
                switch inside it rather than shown alongside. Furigana and
                the pattern picked out, as the lesson prints them. */}
            {sentencesOn && (
              <div className="grammar-examples">
                <div className="grammar-examples__list">
                  {cardHints[HINTS.SENTENCES].map((ex, i) => (
                    <div key={i} className="grammar-example-card">
                      <ExampleSentence ex={{ ...ex, segments: ex.furigana }} showTr={showEx} />
                    </div>
                  ))}
                </div>
                <button onClick={() => setShowEx(e => !e)} className="grammar-examples-toggle">
                  <ChevronIcon direction={showEx ? 'up' : 'down'} size={14} />
                  {showEx ? t.hideTranslation : t.showTranslation}
                </button>
              </div>
            )}

            {/* The bar comes up where Choisir's dock (on a phone) and
                Construire's entry stood. */}
            {!(!answered && (isBuild || (isContrast && !desk))) && (
              <RatingBar active={showRating && !gates.locked} onRate={postReview}
                         hints={answered ? null : { available: availableHints, active: activeHints, onToggle: toggleHint, disabled: gates.locked }} />
            )}
          </>
        )}

        {sheet && (
          <GrammarLessonSheet
            key={sheet}
            id={sheet}
            initial={card && (card.raw_id ?? card.card_id) === sheet ? lessonOf(card) : null}
            session={session}
            onClose={() => setSheet(null)}
          />
        )}
    </StudyStage>
  )
}
