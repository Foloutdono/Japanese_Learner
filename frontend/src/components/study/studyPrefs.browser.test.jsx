import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { PREF_DEFAULTS } from '../../domain/studyPrefs'
import tours from '../../testing/glyphTour.json'
import cards from '../../testing/grammarLadder.json'
import '../../index.css'

// ── 好み: what each choice does where it acts (plan 349) ────────────
// Réglages › Personalize's choices, read where a card is drawn: the
// grammar ring before the answer, the flip card that turns by itself,
// the tour without its tracing stop, the rōmaji in a breakdown's rows.
// The store is stood in for, so each case names the choice it reads.
let prefs = { ...PREF_DEFAULTS }
vi.mock('../../stores/studyPrefs', () => ({ useStudyPrefs: () => prefs }))
vi.mock('../../lib/track', () => ({ track: vi.fn() }))
vi.mock('../../lib/audio', async (o) => ({
  ...(await o()), playClick: vi.fn(), playUi: vi.fn(), playFlip: vi.fn(), stopSpeaking: vi.fn(), playKana: vi.fn(),
}))

const { Flashcard } = await import('./QuizComponents')
const { PointLine } = await import('./GrammarPlate')
const { GlyphTour } = await import('./GlyphTour')
const { SentenceBreakdown } = await import('../analysis/SentenceBreakdown')

afterEach(() => { prefs = { ...PREF_DEFAULTS } })

const settle = (ms = 80) => new Promise(r => setTimeout(r, ms))
const mount = node => render(<LangProvider>{node}</LangProvider>)

describe('the flip card that turns by itself', () => {
  it('turns once its seconds are up, as a tap would', async () => {
    prefs = { ...PREF_DEFAULTS, auto_reveal: 0.1 }
    const onReveal = vi.fn()
    await mount(<Flashcard t={{}} resetKey="山" onReveal={onReveal} front={<span>山</span>} back={<span className="probe-back">mountain</span>} />)
    expect(onReveal).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(onReveal).toHaveBeenCalledTimes(1), { timeout: 2000 })
    expect(document.querySelector('.probe-back')).not.toBeNull()
  })

  it('waits for the learner when the choice is off', async () => {
    const onReveal = vi.fn()
    await mount(<Flashcard t={{}} resetKey="川" onReveal={onReveal} front={<span>川</span>} back={<span>river</span>} />)
    await settle(300)
    expect(onReveal).not.toHaveBeenCalled()
  })
})

describe('the grammar ring before the answer', () => {
  it('stands while the question does, by default', async () => {
    const root = (await mount(<PointLine card={cards.choose} revealed={false} />)).container
    expect(root.querySelector('.gl-ring')).not.toBeNull()
  })

  it('waits for the answer when the learner keeps the progress for after it', async () => {
    prefs = { ...PREF_DEFAULTS, stage_before_reveal: false }
    expect((await mount(<PointLine card={cards.choose} revealed={false} />)).container.querySelector('.gl-ring')).toBeNull()
    expect((await mount(<PointLine card={cards.choose} revealed />)).container.querySelector('.gl-ring')).not.toBeNull()
  })
})

describe('the tour without its tracing stop', () => {
  it('goes from reading to the words, the board never drawn', async () => {
    const onBoard = vi.fn()
    const screen = await mount(<GlyphTour tour={tours.kanji} onBoard={onBoard} trace={false} />)
    await settle()
    const root = screen.container
    expect(root.querySelector('.tour').dataset.stop).toBe('read')
    root.querySelector('.tour__foot .btn-depart').click()
    await settle()
    expect(root.querySelector('.tour').dataset.stop).toBe('use')
    expect(root.querySelector('.gt-board')).toBeNull()
    root.querySelector('.tour__foot .btn-depart').click()
    await settle()
    expect(onBoard).toHaveBeenCalledWith({ misses: 0, shown: false })
  })
})

describe('the rōmaji in a breakdown', () => {
  const hanashi = {
    surface: '話し', start: 0, end: 2, reading: 'はなし', pos: 'verb',
    furigana: [{ text: '話', reading: 'はな' }, { text: 'し' }], kanji_matches: [],
    vocab_match: {
      level: 'N5', raw_id: 'vocab_N5_話す_はなす',
      entry: { kanji: '話す', kana: 'はなす', meaning: 'to speak' }, stats: { status: 'learning' },
    },
  }
  const analysis = { available: true, tokens: [hanashi], grammar: [] }
  const T = { detailsForToken: s => s }

  it('stands beside each word\'s reading when asked for', async () => {
    prefs = { ...PREF_DEFAULTS, breakdown_romaji: true }
    const root = (await mount(<SentenceBreakdown analysis={analysis} t={T} layout="rows" onTokenClick={() => {}} />)).container
    const reading = root.querySelector('.bkd-row__reading')
    expect(reading.querySelector('.bkd-row__romaji').textContent).toBe('hanasu')
    expect(reading.textContent).toBe('はなすhanasu')
  })

  it('is not drawn by default', async () => {
    const root = (await mount(<SentenceBreakdown analysis={analysis} t={T} layout="rows" onTokenClick={() => {}} />)).container
    expect(root.querySelector('.bkd-row__romaji')).toBeNull()
    expect(root.querySelector('.bkd-row__reading').textContent).toBe('はなす')
  })
})
