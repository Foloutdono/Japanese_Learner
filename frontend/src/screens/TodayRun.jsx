import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { apiJson } from '../lib/api'
import { useLang } from '../LangContext'
import { StudyStage } from '../components/study/StudyStage'
import { useRunExit } from '../hooks/useRunExit'
import { SessionPanel } from '../components/study/SessionPanel'
import { SideLookup } from '../components/analysis/SideLookup'
import { GrammarLessonSheet } from '../components/study/GrammarLesson'
import { GrammarGate } from '../components/study/GrammarGate'
import { GlyphGate, glyphGated } from '../components/study/GlyphGate'
import { TourRoute, TourLedger } from '../components/study/TourPanels'
import { useAsk } from '../hooks/useAsk'
import { useGrammarCardAsk } from '../hooks/useGrammarCardAsk'
import { useDesk } from '../hooks/useDesk'
import { CardPanel } from '../components/study/CardPanel'
import { BuildEntry, GrammarTiles } from '../components/study/GrammarPlate'
import { useBuild } from '../hooks/useBuild'
import { Loading } from '../components/ui/Loading'
import { CardTransition } from '../components/study/CardTransition'
import { useReviewGates } from '../hooks/useReviewGates'
import { useMissPage } from '../hooks/useMissPage'
import { MCQGrid, TypeInput, RunHairline } from '../components/study/QuizComponents'
import { DrawingQuiz } from '../components/study/DrawingCanvas'
import ReadingsInput from '../components/study/ReadingsInput'
import RatingBar from '../components/study/RatingBar'
import HintBar from '../components/study/HintBar'
import { CardStrip } from '../components/study/CardStrip'
import { MissPage } from '../components/study/MissPage'
import { useFuriganaDefault } from '../hooks/useFuriganaDefault'
import { hasStrip, lineOf } from '../domain/cardContents'
import SpeakToggle from '../components/study/SpeakToggle'
import { useRevealSpeech } from '../hooks/useRevealSpeech'
import SessionError from '../components/study/SessionError'
import CardPrompt from '../components/study/CardPrompt'
import { GrammarChoice } from '../components/study/GrammarPieces'
import { radicalChoiceRenderer } from '../components/study/radicalChoiceRenderer'
import { ChevronIcon } from '../components/ui/Icons'
import { ExampleSentence } from '../components/dictionary/ExampleSentence'
import { normalizeCard, cardShape, availableHintsFor, wordForm, choiceAnswer, grammarSentence, spokenAs } from '../domain/cardShape'
import { RENDER, HINTS, modeLabel } from '../domain/studyModes'
import { LINE_COLOR } from '../config/tabs'
import { postReview as sendReview, staleCards } from '../lib/reviews'
import { useTodaySummary, refreshToday } from '../stores/today'
import { newCardsSettled } from '../stores/newCards'
import { laneWhere as whereOf, laneTypeOf, parseQuota, quotaParam } from '../domain/lanes'
import { kanaSetLabel } from '../domain/kanaSets'
import { useCardSession, sessionKey } from '../hooks/useCardSession'
import { peekTally } from '../stores/runTally'
import { cardFace } from '../domain/dayClear'
import { romajiEquals } from '../lib/romaji'
import { speakJapanese, playKana, kanaSound, isSpeakOnReveal } from '../lib/audio'

// ── 本日の運行 — the run (plan 070) ───────────────────────────
// The day's queue on the stage: everything due, across every section
// and every personal deck, in one session with no level or mode to
// pick. The gate (screens/TodayScreen.jsx) chose the lanes; they
// arrive in the query (`?lanes=a,b`, absent when every lane is on).
//
// It differs from the five section screens in exactly one way that
// matters, and everything below follows from it: THE MODE IS PER CARD.
// A section session holds one mode for its whole life, so it can put the
// mode in a variable and derive the renderer, the direction and the
// answer widget from it once. Here the next card can be a kanji writing
// drill after a grammar multiple-choice, so all of that is read off
// `card.mode` — which is what domain/cardShape.js does, and why
// components/study/CardPrompt.jsx was extracted rather than copied.
//
// The consequence to keep in view: the review must be posted under the
// mode the card was SERVED in. Post it under anything else and the SRS
// advances a different row than the learner answered.

/** The card's footer strip: where it is from on the left, in the words
 *  the gate used for the lane, and the mode it is served in on the
 *  right. A mixed queue has to say this per card, or a kanji writing
 *  prompt after a grammar question reads as the app losing its place. */
function laneFoot(card, t) {
  const lane = card?.lane
  if (!lane) return undefined
  return { left: whereOf(lane, t, kanaSetLabel), right: modeLabel(t, card.exercise ?? card.mode) }
}

/** The stage floor every section screen gives its card, by structure:
 *  the boosts for vocab and grammar, the specimen floor for kana and
 *  kanji (see index.css), so a card in the queue holds still on reveal
 *  exactly as it does on its own screen. */
function stageClassFor(structureKey) {
  if (structureKey === 'vocab') return 'vocab-card-boost'
  if (structureKey === 'grammar') return 'grammar-card-boost'
  if (structureKey === 'kana' || structureKey === 'kanji') return 'specimen-card-stage'
  return undefined
}

// 区間 (plan 135): a capped run's answered count per lane, for the tab.
function readTaken(key) {
  if (!key) return new Map()
  try {
    return new Map(Object.entries(JSON.parse(window.sessionStorage.getItem(key) ?? '{}')))
  } catch {
    return new Map()
  }
}
function writeTaken(key, taken) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(taken)))
  } catch { /* the count lasts the page */ }
}

export default function TodayRun({ session }) {
  const navigate = useNavigate()
  // A deck's page boards its own lanes (plan 154, the desk's shelf) and
  // names itself as the way back; the gate is everyone else's.
  const leaveToGate = useRunExit(useLocation().state?.from ?? '/today')
  const { t, lang } = useLang()
  const [params] = useSearchParams()
  // The gate's choice. Sorted so the same selection always produces
  // the same string — the session key is built from it.
  const laneParam = (params.get('lanes') ?? '').split(',').filter(Boolean).sort().join(',')
  // One card, in every mode it owes: what the dictionary panel's
  // "review this card" boards for an entry it has just reported due
  // (plan 089). It is not a lane choice — the backend does not filter
  // it by lane or by the level rule — so it rides alongside rather
  // than through laneParam, and it is part of the session key, because
  // a one-card run resuming the day's cached queue would serve the
  // whole day.
  const only = params.get('only') ?? ''
  // 基礎 (plan 186g): one unit of the basics, boarded from its station
  // -- its due reviews, then its cards never met in course order. Not a
  // lane choice either, and its own session.
  const unit = only ? '' : (params.get('unit') ?? '')
  const allChosen = laneParam === ''
  // 回復運転 (plan 217): the run past the day's share, boarded from the
  // cleared gate -- the reviews the learner's ceiling held back today.
  // Its own session: it must not resume the day's.
  const extra = !only && !unit && params.get('extra') === '1'
  // The day's own queue, new cards and all, whichever lanes of it.
  const theDay = !only && !unit && !extra
  // 区間 (plan 135): a run of a chosen length carries each lane's share
  // (`?quota=id:n,...`, domain/lanes.splitTake). The run counts what it
  // has answered and holds per lane and asks only for the rest.
  const quotaRaw = only || unit ? '' : (params.get('quota') ?? '')
  const quota = useMemo(() => parseQuota(quotaRaw), [quotaRaw])
  const capped = quota.size > 0
  const takenKey = `tsuji.todayTaken:${quotaRaw}`
  // card key -> lane id, for every card this run has been handed.
  const laneOfRef = useRef(new Map())
  // lane id -> cards answered. Kept for the tab, so a reload mid-run
  // does not serve a lane its share twice.
  const answeredRef = useRef(null)
  if (answeredRef.current === null) answeredRef.current = readTaken(capped ? takenKey : null)
  const chosenIds = useMemo(() => new Set(laneParam.split(',').filter(Boolean)), [laneParam])

  // The shared summary (the tab badge reads the same one): the run's
  // total for the remaining pill, next_due for the finish. It may
  // still be on its way — the run does not wait for it.
  const { data: summary } = useTodaySummary()
  const [answered, setAnswered] = useState(false)
  const [selected, setSelected] = useState(null)
  const [showRating, setShowRating] = useState(false)
  const [activeHints, setActiveHints] = useState([])
  const [typed, setTyped] = useState('')
  // indice_2's own translation reveal (grammar only).
  const [showEx, setShowEx] = useState(false)
  const [cardNonce, setCardNonce] = useState(0)
  const [cleared, setCleared] = useState(0)
  // What the run paid, for the fare slip at the end (plan 069).
  const [xpTotal, setXpTotal] = useState(0)
  // What the queue said it holds past the last batch and past the cards
  // in hand (`beyond`, routes/today.py); null until a batch has said.
  const [beyond, setBeyond] = useState(null)
  // The card rated and not yet popped: the gates hold it on screen for
  // its stamp and toast, and it is no longer left to do.
  const [ratedKey, setRatedKey] = useState(null)

  const recentlyReviewedRef = useRef(new Map())

  // The lesson gate's doors (plan 186b), as GrammarRun has them: a
  // compare row opens the rival's lesson in a sheet, or on the desk in
  // the run's column beside the lesson that named it.
  const desk = useDesk()
  const [sheet, setSheet] = useState(null)
  const [compared, setCompared] = useState(null)
  const closeCompared = useCallback(() => setCompared(null), [])

  // A card is identified by (id, mode) throughout: the same kanji can be
  // due as a flashcard AND as a writing drill, and those are two cards
  // here even though they share an id. See useCardSession's cardKey.
  const cardKey = useCallback(c => `${c.card_id}|${c.mode}`, [])

  const fetchBatch = useCallback(async (count, excludeIds, signal, answered) => {
    let quotaPart = ''
    if (capped) {
      // Each lane's share, less what it has answered and what it holds
      // (a held card is in the exclude list and not yet answered).
      const left = new Map(quota)
      for (const [id, n] of answeredRef.current) if (left.has(id)) left.set(id, left.get(id) - n)
      for (const key of excludeIds) {
        if (recentlyReviewedRef.current.has(key) || answered?.has(key)) continue
        const id = laneOfRef.current.get(key)
        if (id && left.has(id)) left.set(id, left.get(id) - 1)
      }
      const rest = quotaParam(left)
      if (!rest) {
        setBeyond(0)
        return []
      }
      quotaPart = `&quota=${encodeURIComponent(rest)}`
    }
    // The day's new cards just taken or left on the gate (plan 362): the
    // server hears it before it deals.
    await newCardsSettled()
    const data = await apiJson(
      `/api/today/cards?lang=${lang}&count=${count}`
      + `&exclude=${encodeURIComponent(excludeIds.join(','))}`
      + (only ? `&only=${encodeURIComponent(only)}` : '')
      + (unit ? `&unit=${encodeURIComponent(unit)}` : '')
      + (extra ? '&extra=1' : '')
      // Omitted when everything is chosen: an empty `lanes` already
      // means the whole queue on the backend, and sending the full list
      // would make the session key churn as lanes empty out mid-run.
      + (allChosen ? '' : `&lanes=${encodeURIComponent(laneParam)}`)
      + quotaPart,
      session,
      { signal },
    )
    const cards = data.cards ?? []
    for (const c of cards) if (c.lane?.id) laneOfRef.current.set(cardKey(c), c.lane.id)
    setBeyond(Number.isInteger(data.beyond) ? data.beyond : null)
    return cards
  }, [lang, session, laneParam, allChosen, only, unit, extra, capped, quota, cardKey])

  const extraExcludeIds = useCallback(
    () => Array.from(recentlyReviewedRef.current.keys()),
    [],
  )

  // What the saved queue must not replay: cards answered since, here
  // or anywhere else (lib/reviews, staleCards).
  const checkCached = useCallback(async (cards, signal) => {
    // A resumed queue's cards name their lanes too (plan 135).
    for (const c of cards ?? []) if (c?.lane?.id) laneOfRef.current.set(cardKey(c), c.lane.id)
    await newCardsSettled()
    return staleCards(session, cards, signal, { day: theDay })
  }, [session, cardKey, theDay])
  const { current: card, queueLength, loading, done, error, retry, advance, updateCurrent } = useCardSession({
    // The choice is part of the key: picking different lanes is a
    // different session, and resuming the previous one's cached queue
    // would serve cards from lanes the learner just switched off. So is
    // the language: the cards are localised server-side, so a switch is
    // a fresh queue (as GrammarRun's).
    storageKey: sessionKey('today', only ? `only:${only}` : unit ? `unit:${unit}` : extra ? 'extra' : capped ? `quota:${quotaRaw}` : allChosen ? 'all' : laneParam, lang),
    fetchBatch,
    batchSize: 10,
    cardKey,
    extraExcludeIds,
    checkCached,
  })
  // The key CardTransition crossfades on, and the one any stamp routed
  // onto it must carry. ONE expression, because the two are compared
  // for equality: a stamp whose key does not match the live card is
  // never rendered, and the gate it opened is never closed. This
  // screen had two — `cardKey(card)` above (id|mode, no nonce) against
  // an inline `id:mode:nonce` — which can never be equal, so every
  // promotion stamp here was invisible and every stamped review hung
  // on the 4s safety net, or forever when it also levelled you up
  // (that path arms no timer at all).
  const transitionKey = card ? `${card.card_id}:${card.mode}:${cardNonce}` : null

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- this is an id-keyed reset in shape, but `showRating` (and to a lesser extent `answered`) is also set mid-flow by postReview() below, independent of a card actually changing (it hides the rating bar the instant a rating is tapped, before checkAdvance()'s gates clear and the card actually swaps) — moving these into a key-remounted child would need postReview's mid-review-flow state changes threaded back down into that child too, which is a bigger restructure than this reset justifies. See postReview below.
    setAnswered(false)
    setSelected(null)
    setShowRating(false)
    setActiveHints([])
    setTyped('')
    setShowEx(false)
  }, [card?.card_id, card?.mode, cardNonce])
  // Furigana chosen in Réglages › Card contents (plan 326), after the
  // reset above, since Today clears the hints for each card.
  useFuriganaDefault(card, setActiveHints, { perCard: true })

  // The finish (plan 191, 終着): once the queue is genuinely empty —
  // never on a failed fetch, which the error branch below owns — a run
  // that reviewed anything hands its tally to /today/clear, Today
  // itself since plan 250 (screens/TodayScreen.jsx), which asks the
  // server whether the day is cleared and plays the answer on the gate;
  // a run that reviewed nothing goes back to the gate. The shared summary the tab
  // badge reads is refetched on the way (a minute behind otherwise).
  // `at` is the run's identity there: the finish asks once per run.
  const finished = !error && (done || (!loading && !card))
  useEffect(() => {
    if (!finished) return
    // A capped run's count is kept for a reload mid-run, not past its
    // end: the next run of the same length, dealt the same way, has
    // the same key, and would start with every share already answered.
    if (capped) {
      try { window.sessionStorage.removeItem(takenKey) } catch { /* nothing kept */ }
    }
    if (cleared === 0) {
      navigate('/today', { replace: true, state: null })
      return
    }
    refreshToday()
    const tally = peekTally()
    const at = Date.now()
    const minutes = tally.startedAt ? Math.max(1, Math.round((at - tally.startedAt) / 60000)) : null
    navigate('/today/clear', {
      replace: true,
      state: { run: { at, cleared, xp: xpTotal, minutes, cards: [...tally.faces] } },
    })
  }, [finished, capped, takenKey, cleared, xpTotal, navigate])

  // Every screen's rating flow: the lock, the gates the celebrations
  // open, and the advance once they all close. See hooks/useReviewGates.
  // The nonce rides along with the pop, so a card handed back under the
  // same id still resets to a fresh, unrevealed one. This screen has no
  // picker of its own, so its session key is constant — leaving it
  // unmounts the screen and takes the gates with it.
  const gates = useReviewGates({
    advance: useCallback(() => { advance(); setCardNonce(n => n + 1) }, [advance]),
    sessionKey: 'today',
  })
  const missPage = useMissPage(card, session, () => gates.release('page'))

  const nc = card ? normalizeCard(card) : null
  const { structureKey, renderer, isRadical, isFill, isContrast, isBuild, isWrite, isF2B } = cardShape(nc ?? {})

  // 教順 (plan 186b): a grammar point the learner has never met is read
  // before it is drilled, here as on its own run (GrammarRun's gate,
  // plan 087). The day's ration hands a novice は and を in this queue,
  // and a rule to rate before anyone has said what it does taught
  // nothing. Seen is a flag on the queued card (updateCurrent keeps it
  // in the session mirror), so a reload does not gate again. Once met,
  // the lesson is a tap from the card: the corner magnifier opens the
  // point's dictionary entry, lesson and all, after the reveal (see
  // CardPrompt's grammar branch).
  // Once per POINT (plan 194): the server says the tutorial is due in
  // `tutorial`; a card queued before it said nothing, and gates as then.
  const gated = Boolean(card && structureKey === 'grammar' && card.lesson && !card.lesson_seen
    && (card.tutorial ?? card.stage === 'new'))
  // The lesson as the gate and the sheet print it: the card's identity
  // over the embedded lesson. The level is the id's (grammar_N5_は).
  const lessonOf = c => c.lesson && ({
    ...c.lesson, raw_id: c.raw_id ?? c.card_id,
    level: /^grammar_(N[1-5])_/.exec(c.raw_id ?? c.card_id)?.[1],
    pattern: c.grammar, structure: c.structure, meaning: c.meaning, stage: c.stage,
  })
  // 初見 (plan 216): a kana or a kanji never met is shown before it is
  // drilled -- what it reads, its strokes traced, a few words -- as a
  // grammar point is asked. Seen is the same flag on the queued card.
  const glyphing = (structureKey === 'kana' || structureKey === 'kanji') && glyphGated(card)
  // 発見 on the desk (plan 187f): a point's tour stands on the three
  // panels, its stops at the left and its plate at the right, from what
  // the tour says of where it stands.
  const [tourView, setTourView] = useState(null)
  // 問 in the tour (plan 204): a thread per stop, kept for the run.
  const asking = useAsk(session, 'grammar')
  const touring = desk && gated && Boolean(card?.lesson?.tour)
  const comparing = desk && gated && compared?.card === transitionKey
    ? { category: 'grammar', id: compared.id }
    : null

  const cardHints = nc?.hints ?? {}
  const availableHints = availableHintsFor(nc)
  const choicesOn = activeHints.includes(HINTS.CHOICES) && Array.isArray(cardHints[HINTS.CHOICES])
  const sentencesOn = activeHints.includes(HINTS.SENTENCES) && Array.isArray(cardHints[HINTS.SENTENCES])

  function toggleHint(key) {
    setActiveHints(hs => {
      if (hs.includes(key)) return structureKey === 'grammar' ? [] : hs.filter(h => h !== key)
      return structureKey === 'grammar' ? [key] : [...hs, key]
    })
  }

  function markReviewed(key) {
    recentlyReviewedRef.current.set(key, true)
    setTimeout(() => recentlyReviewedRef.current.delete(key), 8000)
  }

  // 音 — speak on reveal (lib/audio/reveal.js): a card says its answer
  // as its own run has it say it, unless the switch is off. A kana says
  // its sound and a word its reading, with the switch beside the hints;
  // a kanji, a section's or a deck's, its reading once drawn; a grammar
  // card its sentence (below), with the switch in the head. A personal
  // deck's word or sentence says nothing, as in the deck's own run.
  const personal = nc?.source === 'custom'
  const speaksWord = !personal && (structureKey === 'kana' || structureKey === 'vocab')
  const speaksSentence = !personal && structureKey === 'grammar' && (isFill || isContrast || isBuild || isWrite)

  function reveal() {
    setAnswered(true)
    setShowRating(true)
    // The first reveal says it, in the reveal's own tick, the tap's:
    // iOS speaks only from a gesture (lib/audio/speech.js).
    if (answered || !isSpeakOnReveal()) return
    if (structureKey === 'kana') playKana(kanaSound(nc))
    else if (speaksWord || renderer === RENDER.DRAW) speakJapanese(nc.kana, spokenAs(nc))
  }

  // Construire's answer (plan 194): typed into the entry under the card,
  // shown in the card's hole as it is typed.
  const entry = useBuild(card?.build && cardShape(card).isBuild ? card : null, {
    session, lang, onDone: reveal, resetKey: cardNonce,
  })
  // The sentence, as GrammarRun says it: fill-in's, Choisir's with its
  // hole filled, Construire's once the verdict brings it, Écrire's
  // model. Keyed on the card in hand: the next card is drawn under this
  // one's reveal for a render (the reset above is an effect).
  useRevealSpeech(speaksSentence ? grammarSentence(nc, entry?.verdict) : null, answered, transitionKey)
  // The same sentence taken apart in the reveal corner and asked about
  // (plan 340), as the grammar run has them: a card that says one.
  const { breakdown, asking: cardAsking, target: cardAsk } = useGrammarCardAsk({
    session, card: structureKey === 'grammar' ? nc : null, entry, selected, answered, level: card?.level,
  })

  function onMCQAnswer(choice) {
    if (answered) return
    setSelected(choice)
    reveal()
  }

  function postReview(quality) {
    if (!card) return

    // The gates own the lock, so a review already in flight is refused
    // here rather than half-fired: everything below is this screen's
    // own business, and none of it should run twice. The stamp is keyed
    // on the transition's own key, not the bare card id — this queue is
    // mixed-mode and carries the same card under two of them, and a
    // stamp keyed on the id alone was once handed to a transition that
    // could never match it, which hung every stamped review.
    // The card's face goes on the run's tally for the finish (plans 191,
    // 250): what it was, its line, its verdict and its climb -- the
    // board's À revoir opens the ones missed.
    const preview = card.review_preview?.[quality]
    const opens = missPage.due(quality)
    if (!gates.review(preview, {
      cardKey: transitionKey, quality, hold: opens ? ['page'] : [], face: cardFace(card, { quality, preview }),
    })) return
    if (opens) missPage.open()

    setShowRating(false)
    setRatedKey(transitionKey)

    // From here on no refill, even one already in flight, may hand this
    // exact card back. Keyed by (id, mode) like everything else in this
    // session — excluding the bare id would also suppress the same
    // card's OTHER due mode, which the learner has not answered.
    markReviewed(cardKey(card))
    if (capped && card.lane?.id) {
      const id = card.lane.id
      answeredRef.current.set(id, (answeredRef.current.get(id) ?? 0) + 1)
      writeTaken(takenKey, answeredRef.current)
    }
    setCleared(n => n + 1)
    setXpTotal(x => x + (card.review_preview?.[quality]?.xp_earned ?? 0))

    // The mode travels with the card, never from screen state — see the
    // note at the top of this file. Fire-and-forget, same as every other
    // screen's review call; lib/reviews charges the fare and raises the
    // run-out sheet on a 402 (plan 069).
    sendReview('/api/today/review', session, {
      card_id: card.card_id,
      mode: card.mode,
      quality,
      prev_stage: card.stage ?? null,
    }, { cleared: cleared + 1 }).catch(() => {})
  }

  // Left in this run: the cards in hand not yet rated, and what the
  // queue said it holds past them at the last batch. Not the gate's
  // figure counted down: the queue is no snapshot -- a card rated a
  // miss is due again minutes later and comes back, others fall due as
  // the run goes on -- and a count taken down from the gate's read 0
  // with the run still serving. Until a batch has said, the gate's
  // figure less what was cleared is all there is; null (no pill) until
  // the summary is in.
  const chosenDue = unit ? null
    : capped
    ? [...quota.values()].reduce((n, v) => n + v, 0)
    : summary
    ? (allChosen ? (summary.total ?? 0)
      : (summary.lanes ?? []).filter(l => chosenIds.has(l.id)).reduce((n, l) => n + l.due, 0))
    : null
  const inHand = queueLength - (card && ratedKey === transitionKey ? 1 : 0)
  const remaining = beyond != null ? inHand + beyond
    : chosenDue == null ? null : Math.max(0, chosenDue - cleared)

  // The stage's words: where the card in hand is from, in the words
  // the gate used, and the mode it is served in. Before a card, the
  // run's own name. The pigment is per CARD, not per screen (every
  // other study screen names one section; this queue draws a kanji
  // card, then grammar, then a personal deck).
  const where = card?.lane ? whereOf(card.lane, t, kanaSetLabel) : t.todayTitle
  const sub = card ? modeLabel(t, card.exercise ?? card.mode) : undefined
  const color = card?.lane ? LINE_COLOR[laneTypeOf(card.lane)] : undefined
  // The run's length as it stands, cleared and left: a card coming
  // back lengthens the bar rather than running past its end.
  const length = remaining == null ? null : cleared + remaining
  const pct = length ? Math.min(100, Math.round((100 * cleared) / length)) : 0

  return (
    <StudyStage
      color={color}
      onLeave={leaveToGate}
      report={showRating && card ? { card } : null}
      menu={{ session, speaks: Boolean(card && !gated && (speaksSentence || speaksWord)), line: hasStrip(card) ? lineOf(card) : null }}
      leaveLabel={t.stageGate}
      // A phone's head says the run and how far into it, on one line
      // (plan 361): the card's own foot says where it is from.
      where={desk ? where : t.todayTitle}
      sub={sub}
      remaining={desk || length == null ? remaining : `${cleared} / ${length}`}
      // The speak-on-reveal switch for a card that says a sentence, in
      // the head as GrammarRun keeps it.
      aside={card && !gated && speaksSentence ? <SpeakToggle variant="head" /> : undefined}
      toast={gates.xpToast}
      onToastDone={gates.toastDone}
      records
      panel={touring ? <TourRoute point={lessonOf(card)} view={tourView} ask={asking} />
        : card && !glyphing ? <CardPanel card={card} remaining={remaining} keys={structureKey === 'kanji' && renderer === RENDER.TYPE ? 'readings' : undefined} /> : null}
      done={done}
      side={error && !card ? null : (
        <SideLookup lookup={comparing} onExit={closeCompared} session={session}>
          {touring ? <TourLedger point={lessonOf(card)} view={tourView} /> : <SessionPanel done={done} misses={false} />}
        </SideLookup>
      )}
      sideLabel={t.dictionaryTitle}
    >
      {/* The run's own hairline: what this session has cleared of what
          it has to clear, in the day's gold. A mixed queue has no
          per-deck stage split to draw, so the bar is the run's. */}
      {length > 0 && <RunHairline pct={pct} color="var(--accent2)" />}

      {error && !card && <SessionError error={error} onRetry={retry} session={session} />}
      {loading && !card && <Loading />}

        {card && gated && (
          <div className="gl-gate">
            <GrammarGate
              point={lessonOf(card)}
              session={session}
              onCompare={id => (desk ? setCompared({ card: transitionKey, id }) : setSheet(id))}
              onBoard={() => updateCurrent({ lesson_seen: true })}
              onLesson={() => setSheet(card.raw_id ?? card.card_id)}
              onView={setTourView}
              ask={asking}
            />
          </div>
        )}

        {card && glyphing && (
          <div className="gt-gate">
            <GlyphGate card={card} session={session} onBoard={() => updateCurrent({ lesson_seen: true })} />
          </div>
        )}

        {card && !gated && !glyphing && (
          <>
            {/* The help switch sits above the card, which is where the
                section screens put it. Below the card it was past the
                fold on a drawing mode, so the one control that rescues
                a card you cannot answer was hidden exactly when you
                needed it. Where the card is from is on its own footer
                strip (see laneFoot), as on every other study card.
                A card that says its word keeps the speak-on-reveal
                switch at the end of the row, which then stands even
                with no hint to offer. */}
            <HintBar
              available={availableHints} active={activeHints}
              onToggle={toggleHint} disabled={gates.locked} speaks={speaksWord}
              personalize={hasStrip(card) ? lineOf(card) : null} session={session}
            />

            <CardTransition
              className={stageClassFor(structureKey)}
              cardKey={transitionKey}
              stamp={gates.stamp}
              stage={card.stage}
              progress={card.progress ?? null}
              ladder={Boolean(card.step)}
              revealed={answered}
              onStampDone={gates.stampDone}
            >
              <CardPrompt
                card={nc} t={t} session={session}
                answered={answered} cardNonce={cardNonce}
                activeHints={activeHints} selected={selected} entry={entry} onFlashcardReveal={reveal}
                foot={laneFoot(card, t)}
                breakdown={breakdown}
                ask={cardAsk.key != null ? { ...cardAsk, asking: cardAsking } : null}
              />
            </CardTransition>

            {/* Every MCQ block below mirrors the section screens exactly
                — the choices are flattened to whichever side is not the
                prompt, which is a per-structure decision the payload
                does not make for us. */}
            {structureKey === 'kana' && choicesOn && (
              <MCQGrid
                choices={cardHints[HINTS.CHOICES] ?? []}
                correct={nc.direction === 'b2f' ? nc.kana : nc.romaji}
                selected={selected} answered={answered} onAnswer={onMCQAnswer}
              />
            )}

            {structureKey === 'kanji' && isRadical && choicesOn && (
              <MCQGrid
                choices={(cardHints[HINTS.CHOICES] ?? []).map(c => c.char)}
                correct={nc.radical?.char}
                formatChoice={radicalChoiceRenderer(cardHints[HINTS.CHOICES] ?? [])}
                selected={selected} answered={answered} onAnswer={onMCQAnswer}
              />
            )}

            {structureKey === 'kanji' && !isRadical && choicesOn && (
              <MCQGrid
                choices={(cardHints[HINTS.CHOICES] ?? []).map(c => isF2B ? c.meaning : c.kanji)}
                correct={isF2B ? nc.meaning : nc.kanji}
                glosses={isF2B}
                selected={selected} answered={answered} onAnswer={onMCQAnswer}
              />
            )}

            {structureKey === 'vocab' && choicesOn && (
              <MCQGrid
                choices={(cardHints[HINTS.CHOICES] ?? []).map(c => isF2B ? c.meaning : wordForm(c))}
                correct={isF2B ? nc.meaning : wordForm(nc)}
                glosses={isF2B}
                selected={selected} answered={answered} onAnswer={onMCQAnswer}
              />
            )}

            {/* The contrast drill's rivals (plan 087): the exercise, always on. */}
            {structureKey === 'grammar' && isContrast && (
              (desk || !answered) && (
                <GrammarTiles
                  choices={nc.contrast?.choices ?? []}
                  correct={choiceAnswer(nc)}
                  readings={nc.choices_furigana}
                  selected={selected} answered={answered} onAnswer={onMCQAnswer}
                />
              )
            )}

            {structureKey === 'grammar' && choicesOn && (
              <MCQGrid
                choices={cardHints[HINTS.CHOICES] ?? []}
                correct={isFill || !isF2B ? nc.grammar : nc.meaning}
                glosses={isF2B && !isFill}
                formatChoice={c => <GrammarChoice text={c} readings={nc.choices_furigana} />}
                selected={selected} answered={answered} onAnswer={onMCQAnswer}
              />
            )}

            {structureKey === 'standard' && choicesOn && (
              <MCQGrid
                choices={cardHints[HINTS.CHOICES] ?? []}
                correct={isF2B ? nc.back : nc.front}
                selected={selected} answered={answered} onAnswer={onMCQAnswer}
              />
            )}

            {/* indice_2 — grammar's example sentences, translation
                hidden until asked for. */}
            {structureKey === 'grammar' && sentencesOn && (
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

            {/* kanji.readings — every on'yomi/kun'yomi typed in,
                self-graded against the full accepted list on submit. */}
            {structureKey === 'kanji' && renderer === RENDER.TYPE && (
              <ReadingsInput
                key={`${card.card_id}:${cardNonce}`}
                readings={nc.readings}
                kanji={nc.kanji}
                shares={nc.reading_shares}
                submitted={answered}
                onSubmit={reveal}
              />
            )}

            {/* kana.write_romaji — the one typed answer the app checks
                itself, leniently, as feedback beside the self-rating. */}
            {structureKey === 'kana' && renderer === RENDER.TYPE && (
              <TypeInput
                value={typed} onChange={setTyped} onSubmit={reveal}
                submitted={answered} answer={nc.romaji}
                isCorrect={romajiEquals(typed, nc.romaji)}
              />
            )}

            {renderer === RENDER.DRAW && (
              <DrawingQuiz
                kanji={structureKey === 'kana' ? nc.kana : nc.kanji}
                // Without this the canvas keeps the previous card's ink:
                // Canvas clears on resetKey changing, and nothing else.
                resetKey={`${card.card_id}:${cardNonce}`}
                onValidate={reveal}
              />
            )}

            {/* Construire's entry, under the card as the practice runs
                take theirs (plan 194). */}
            {entry && !answered && <BuildEntry entry={entry} t={t} />}

            {/* The strip the learner chose (plan 326). */}
            <CardStrip card={card} revealed={showRating || missPage.page !== null} session={session} />

            {/* The bar comes up where Choisir's dock (on a phone) and
                Construire's entry stood (plan 194). */}
            {!(structureKey === 'grammar' && !answered && (entry || (isContrast && !desk))) && (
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

        {/* The page a stuck card opens when it is missed (plan 367). */}
        {missPage.page && <MissPage {...missPage.page} session={session} onClose={missPage.close} />}

    </StudyStage>
  )
}
