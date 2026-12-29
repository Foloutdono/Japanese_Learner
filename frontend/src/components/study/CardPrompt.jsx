import { GrammarWrite } from './GrammarWork'
import { GrammarChoose, GrammarConstruire, PointLine } from './GrammarPlate'
import {
  InlineReveal, Flashcard, CharDisplay, MeaningDisplay, RevealActions, CardRegister,
} from './QuizComponents'
import { FuriganaWord } from './Readings'
import {
  GrammarRule, GrammarStructure, GrammarAnswer, GrammarFillSentence,
} from './GrammarPieces'
import { RadicalAnswer } from './RadicalPieces'
import PromptCard from './PromptCard'
import { AskEntry } from './AskPage'
import { useAskPage } from '../../hooks/useAskPage'
import { useDesk } from '../../hooks/useDesk'
import { speakJapanese, playKana, kanaSound } from '../../lib/audio'
import { RENDER, HINTS } from '../../domain/studyModes'
import { wordForm, cardShape, readingOf, spokenAs } from '../../domain/cardShape'

// ── The face of a card, for every source the app has ─────────────
// Extracted from StudyScreen, which had grown the only complete set of
// these, so the daily queue (screens/TodayScreen) could render a mixed
// session without a second copy. A second copy is precisely what let
// routes/frequency.py and routes/theme_vocab.py keep emitting a retired
// payload shape for months after the sections moved on -- the same
// mistake on the other side of the wire.
//
// ONE generalisation was needed to make it serve both: `renderer`,
// `isRadical` and the rest are read off THIS CARD's mode rather than a
// session-level one. A section or deck session is unaffected (every
// card in it carries that session's mode), but the daily queue holds a
// different mode per card, which a session-level variable cannot
// describe.

export default function CardPrompt({
  card,              // already normalized (see normalizeCard)
  t,
  session,
  answered,
  cardNonce,
  activeHints = [],
  onFlashcardReveal,
  // The choice taken on a contrast card, so Choisir can say why a rival
  // was the trap (plan 194).
  selected = null,
  // Construire's answer, held by the run (useBuild), whose entry stands
  // under the card (plan 194).
  entry = null,
  // The card's footer strip — what this card is, which way it is
  // being studied. The section screens build it from their own
  // selection; the daily queue and a deck session build it per card.
  foot,
  // A grammar card that says a sentence, taken apart in the reveal
  // corner (`breakdown`: the sentence and its translation) and asked
  // about once answered (`ask`: the run's useAsk, with the card's thread
  // as `key`, `context` and `open`; plan 340, as GrammarRun has them).
  breakdown = null,
  ask = null,
}) {
  // 問 (plan 340): a button in the card on a phone, a door in its corner
  // on the desk, where the card has no height to spare for one.
  const desk = useDesk()
  const askPage = useAskPage()
  const askDoor = desk && ask?.open ? askPage.show : null

  if (!card) return null

  const c = card
  const { structureKey, isF2B, renderer, isFill, isContrast, isRadical, isWordReading, isBuild, isWrite, step } = cardShape(c)
  const resetKey = `${c.card_id}:${cardNonce}`

  const cardHints = c.hints ?? {}
  const choicesOn = activeHints.includes(HINTS.CHOICES) && Array.isArray(cardHints[HINTS.CHOICES])
  const furiganaOn = activeHints.includes(HINTS.FURIGANA) && Array.isArray(cardHints[HINTS.FURIGANA])
  // fill_in's own reveal is the flip, same as every other mode here —
  // choicesOn is what decides whether the flip is replaced by the
  // options grid instead.
  const showChoices = choicesOn

  /** The vocab word, with furigana when the hint is on and the card has it.
   *  `size` is FuriganaWord's own (unrelated to the specimen scale, see
   *  Readings.jsx); the plain CharDisplay fallback is always the word
   *  rung -- this is only ever called at the specimen's word size. */
  function wordDisplay(size) {
    const parts = furiganaOn ? cardHints[HINTS.FURIGANA] : null
    if (parts?.length) return <FuriganaWord parts={parts} size={size} />
    return <CharDisplay char={wordForm(c)} variant="word" />
  }

  // ── kana ────────────────────────────────────────────────────
  if (structureKey === 'kana') {
    const dictCategory = (c.deck ?? '').startsWith('hiragana') ? 'hiragana' : 'katakana'
    const isB2F = c.direction === 'b2f'
    const prompt = isB2F ? c.romaji : c.kana
    const answer = isB2F ? c.kana : c.romaji
    const romajiPrompt = text => <CharDisplay char={text} size={44} />

    if (renderer === RENDER.TYPE) {
      // write_romaji — the kana is shown, type its reading.
      return (
        <PromptCard foot={foot}>
          <CharDisplay char={c.kana} variant="glyph" />
          <RevealActions
            t={t} revealed={answered} resetKey={resetKey}
            dictTerm={c.kana} dictCategory={dictCategory} session={session}
            onReplaySound={() => playKana(kanaSound(c))}
          />
        </PromptCard>
      )
    }
    if (renderer === RENDER.DRAW) {
      return (
        <PromptCard foot={foot}>
          {romajiPrompt(c.romaji)}
          <RevealActions
            t={t} revealed={answered} resetKey={resetKey}
            dictTerm={c.kana} dictCategory={dictCategory} session={session}
            onReplaySound={() => playKana(kanaSound(c))}
          />
        </PromptCard>
      )
    }
    return (
      <PromptCard foot={foot}>
        {!showChoices ? (
          <Flashcard
            t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
            front={isB2F ? romajiPrompt(prompt) : <CharDisplay char={prompt} variant="glyph" />}
            back={isB2F ? <CharDisplay char={answer} variant="glyph" /> : romajiPrompt(answer)}
            dictTerm={c.kana} dictCategory={dictCategory} session={session}
            onReplaySound={() => playKana(kanaSound(c))}
          />
        ) : (
          <>
            {isB2F ? romajiPrompt(prompt) : <CharDisplay char={prompt} variant="glyph" />}
            <RevealActions
              t={t} revealed={answered} resetKey={resetKey}
              dictTerm={c.kana} dictCategory={dictCategory} session={session}
              onReplaySound={() => playKana(kanaSound(c))}
            />
          </>
        )}
      </PromptCard>
    )
  }

  // ── kanji ───────────────────────────────────────────────────
  if (structureKey === 'kanji') {
    if (renderer === RENDER.TYPE) {
      // readings — the kanji is shown, every reading is typed into
      // ReadingsInput below. No flip: the answer is not one thing to
      // uncover but a set the learner produces.
      return (
        <PromptCard foot={foot}>
          <CharDisplay char={c.kanji} variant="glyph" />
          <RevealActions
            t={t} revealed={answered} resetKey={resetKey}
            dictTerm={c.kanji} dictCategory="kanji" session={session}
            onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
          />
        </PromptCard>
      )
    }
    if (isRadical) {
      // radical — the kanji is shown, the radical it is filed under is
      // the answer. Same flip/choices split as the meaning flashcards.
      return (
        <PromptCard foot={foot}>
          {!showChoices && (
            <Flashcard
              t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
              front={<CharDisplay char={c.kanji} variant="glyph" />}
              back={
                /* The kanji stays on the back, dimmed — the answer needs
                   something to be an answer ABOUT, and on the cards
                   where the radical IS the kanji, an unchanged-looking
                   card otherwise. */
                <div className="radical-reveal">
                  <div className="radical-reveal__kanji" lang="ja">{c.kanji}</div>
                  <RadicalAnswer radical={c.radical} t={t} />
                </div>
              }
              dictTerm={c.kanji} dictCategory="kanji" session={session}
              onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
            />
          )}
          {showChoices && (
            <>
              <CharDisplay char={c.kanji} variant="glyph" />
              {answered && <RadicalAnswer radical={c.radical} t={t} />}
              <RevealActions
                t={t} revealed={answered} resetKey={resetKey}
                dictTerm={c.kanji} dictCategory="kanji" session={session}
                onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
              />
            </>
          )}
        </PromptCard>
      )
    }
    if (renderer === RENDER.DRAW) {
      return (
        <PromptCard foot={foot}>
          <MeaningDisplay meaning={c.meaning} size={32} />
          {c.kana && <div className="quiz-subtitle">({c.kana})</div>}
          <RevealActions
            t={t} revealed={answered} resetKey={resetKey}
            dictTerm={c.kanji} dictCategory="kanji" session={session}
            onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
          />
        </PromptCard>
      )
    }
    return (
      <PromptCard foot={foot}>
        {!showChoices && (
          <Flashcard
            t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
            front={isF2B
              ? <>
                  <CharDisplay char={c.kanji} variant="glyph" />
                  {/* The card says what it asks (plan 276): the back
                      prints readings too, and only the meaning is graded. */}
                  <p className="prompt-ask">{t.askKanjiMeaning}</p>
                </>
              : <MeaningDisplay meaning={c.meaning} size={44} />}
            back={
              <InlineReveal
                t={t} kana={c.kana} shares={c.reading_shares} glyph={c.kanji} session={session} isLarge={isF2B}
                main={isF2B ? <MeaningDisplay meaning={c.meaning} size={28} /> : <CharDisplay char={c.kanji} variant="word" />}
              />
            }
            dictTerm={c.kanji} dictCategory="kanji" session={session}
            onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
          />
        )}
        {showChoices && (
          <>
            <InlineReveal
              t={t} kana={c.kana} shares={c.reading_shares} glyph={c.kanji} session={session} revealed={answered}
              main={isF2B ? <CharDisplay char={c.kanji} variant="glyph" /> : <MeaningDisplay meaning={c.meaning} size={44} />}
            />
            <RevealActions
              t={t} revealed={answered} resetKey={resetKey}
              dictTerm={c.kanji} dictCategory="kanji" session={session}
              onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
            />
          </>
        )}
      </PromptCard>
    )
  }

  // ── vocab ───────────────────────────────────────────────────
  if (structureKey === 'vocab') {
    return (
      <PromptCard foot={foot}>
        {isWordReading && (
          /* word_reading — the written word is shown and the answer is
             how it is read. No meaning on either face: this drill is
             about reading, not knowing. */
          <Flashcard
            t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
            front={<><CharDisplay char={c.kanji} variant="word" /><CardRegister card={c} t={t} /></>}
            back={
              /* Both halves of the answer, and both are needed. The
                 furigana says WHICH kanji takes which part of the
                 reading; the plain kana below is the reading as one
                 word, which is what was actually asked for. */
              <div>
                {c.furigana?.length
                  ? <FuriganaWord parts={c.furigana} size={64} answer />
                  // 56 was the nearest the old numeric scale had; the
                  // word rung (72px) is the closer of the two per plan
                  // 048 (56 sits 16px from word, 48px from glyph).
                  : <CharDisplay char={c.kanji} variant="word" />}
                <div className="flashcard-reading" lang="ja">{c.kana}</div>
              </div>
            }
            dictTerm={wordForm(c)} dictKana={c.kana} dictCategory="vocab" session={session}
            onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
          />
        )}

        {!isWordReading && !showChoices && (
          <Flashcard
            t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
            /* The meaning-first direction hands the prompt to
               MeaningDisplay, not to the specimen box: a gloss line is
               prose, and CharDisplay's one nowrap line at the word rung
               ran a two-gloss meaning out of both card edges. See
               VocabScreen's copy of this call for the full note. */
            front={
              <>
                {isF2B ? wordDisplay(72) : <MeaningDisplay meaning={c.meaning} size={44} />}
                <CardRegister card={c} t={t} />
              </>
            }
            back={
              <InlineReveal
                t={t} kana={c.kanji ? c.kana : null} isLarge={isF2B} stacked={isF2B}
                main={isF2B
                  ? <MeaningDisplay meaning={c.meaning} size={28} />
                  : <CharDisplay char={wordForm(c)} variant="word" />}
              />
            }
            dictTerm={wordForm(c)} dictKana={c.kana} dictCategory="vocab" session={session}
            onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
          />
        )}

        {!isWordReading && showChoices && (
          <>
            <InlineReveal
              t={t} kana={c.kanji ? c.kana : null} revealed={answered}
              main={
                <>
                  {isF2B
                    ? <CharDisplay char={wordForm(c)} variant="word" />
                    : <MeaningDisplay meaning={c.meaning} size={44} />}
                  <CardRegister card={c} t={t} />
                </>
              }
            />
            <RevealActions
              t={t} revealed={answered} resetKey={resetKey}
              dictTerm={wordForm(c)} dictKana={c.kana} dictCategory="vocab" session={session}
              onReplaySound={() => speakJapanese(readingOf(c), spokenAs(c))}
            />
          </>
        )}
      </PromptCard>
    )
  }

  // ── grammar ─────────────────────────────────────────────────
  if (structureKey === 'grammar') {
    // The point's dictionary entry, behind the same corner magnifier
    // kanji/kana/vocab carry -- by the card's ID, never its pattern (a
    // pattern embeds ／ and 〜; see analysis/lookup.js). A personal
    // card names no catalogue point, so it has no entry to open and
    // RevealActions renders nothing for it.
    const pointId = c.source === 'custom' ? null : (c.raw_id ?? c.card_id)
    // What it opens instead: the lesson the card was written with, when
    // there is more of it than the card's own two faces -- a formation,
    // a step, a sentence or a rival (decks.py's build_personal_card).
    const lesson = c.source === 'custom' ? writtenLesson(c) : null
    return (
      <PromptCard className="grammar-prompt" foot={foot}>
        {/* A ladder card shows the point's steps in its corner (plan
            194); Choisir and Construire draw their own. */}
        {step && !isContrast && !isBuild && <PointLine card={c} revealed={Boolean(answered)} t={t} />}
        {/* Every mode here is the same card with a different front: a
            rule, a meaning, or a sentence. The flip is the reveal in
            all three, and switching the choices on replaces the flip
            rather than sitting beside it — same resolution kanji/vocab
            use for their own indice_1. The contrast drill (plan 087)
            has no flip: its rivals are the exercise, under the card,
            and the reveal is the answer chosen. */}
        {isBuild || isWrite ? (
          <>
            {isBuild
              ? <GrammarConstruire key={resetKey} card={c} answered={answered} entry={entry} onDone={onFlashcardReveal} session={session} t={t} />
              : <GrammarWrite key={resetKey} card={c} answered={answered} onDone={onFlashcardReveal} session={session} />}
            {/* Construire turns its own card to the point (plan 194). */}
            {answered && isWrite && <GrammarAnswer card={c} size={36} divided />}
            <RevealActions
              t={t} revealed={answered} resetKey={resetKey}
              dictCategory="grammar" dictId={pointId} session={session} lesson={lesson} breakdown={breakdown} onAsk={askDoor} />
          </>
        ) : isContrast ? (
          <>
            <GrammarChoose card={c} revealed={answered} selected={selected} t={t} />
            <RevealActions
              t={t} revealed={answered} resetKey={resetKey}
              dictCategory="grammar" dictId={pointId} session={session} lesson={lesson} breakdown={breakdown} onAsk={askDoor} />
          </>
        ) : !choicesOn ? (
          <Flashcard
            t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
            front={
              isFill
                ? <GrammarFillSentence card={c} />
                : isF2B
                  ? (
                    <>
                      <GrammarRule text={c.grammar} parts={c.grammar_furigana} size={52} />
                      <GrammarStructure text={c.structure} parts={c.structure_furigana} />
                    </>
                  )
                  : <MeaningDisplay meaning={c.meaning} size={34} />
            }
            back={
              isFill
                ? (
                  /* The sentence stays on the back, dimmed: the answer
                     is which rule is at work IN IT. */
                  <>
                    <GrammarFillSentence card={c} echo revealed />
                    <GrammarAnswer card={c} size={40} />
                  </>
                )
                : isF2B
                  ? <MeaningDisplay meaning={c.meaning} size={30} />
                  : (
                    <>
                      <GrammarRule text={c.grammar} parts={c.grammar_furigana} size={44} />
                      <GrammarStructure text={c.structure} parts={c.structure_furigana} />
                    </>
                  )
            }
            dictCategory="grammar" dictId={pointId} session={session} lesson={lesson}
            breakdown={breakdown} onAsk={askDoor}
          />
        ) : (
          /* Choices on — the prompt does NOT swap: the answer is
             whichever MCQ row lights up below, not a second face here.
             fill_in is the exception, since its own prompt is the
             sentence and the rule named below is worth seeing spelled
             out next to it. */
          <>
            {isFill
              ? <GrammarFillSentence card={c} revealed={answered} />
              : isF2B
                ? (
                  <>
                    <GrammarRule text={c.grammar} parts={c.grammar_furigana} size={52} />
                    <GrammarStructure text={c.structure} parts={c.structure_furigana} />
                  </>
                )
                : <MeaningDisplay meaning={c.meaning} size={34} />}
            {isFill && answered && <GrammarAnswer card={c} size={36} divided />}
            <RevealActions
              t={t} revealed={answered} resetKey={resetKey}
              dictCategory="grammar" dictId={pointId} session={session} lesson={lesson} breakdown={breakdown} onAsk={askDoor} />
          </>
        )}
        {ask && <AskEntry ask={ask.asking} askKey={ask.key} context={ask.context} open={ask.open} title={t.grammarTitle} control={askPage} launch={!desk} onDesk />}
      </PromptCard>
    )
  }

  // ── standard (a hand-written front/back pair) ────────────────
  return (
    <PromptCard foot={foot}>
      <Flashcard
        t={t} resetKey={resetKey} onReveal={onFlashcardReveal}
        front={
          <div className="study-front-text" style={{ '--front-size': (isF2B ? c.front : c.back)?.length === 1 ? '80px' : '32px' }}>
            {isF2B ? c.front : c.back}
          </div>
        }
        back={
          <div className="study-front-text" style={{ '--front-size': '28px' }}>
            {isF2B ? c.back : c.front}
          </div>
        }
        dictTerm={c.front} dictCategory="vocab" session={session}
      />
    </PromptCard>
  )
}

// A written grammar card's lesson as GrammarLessonSheet opens it: keyed
// by the card, so the sheet's stack takes it without a fetch. Null when
// the card was written with nothing past its rule and meaning.
function writtenLesson(c) {
  const l = c.lesson
  if (!l) return null
  const more = l.structure || l.steps?.length || l.examples?.length || l.compare?.length
  return more ? { ...l, raw_id: `custom:${c.card_id}` } : null
}
