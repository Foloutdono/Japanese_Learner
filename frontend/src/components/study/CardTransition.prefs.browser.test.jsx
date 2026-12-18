import { describe, it, expect, vi, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { CardTransition } from './CardTransition'
import { PREF_DEFAULTS } from '../../domain/studyPrefs'

vi.mock('../../lib/audio', async (o) => ({ ...(await o()), playSfx: vi.fn() }))

// ── 好み: the progress before the answer (plan 349) ──────────────
// A learner who turned the switch off sees neither the stage word nor
// the band while the question stands, and both once it is answered;
// the switch left on (never chosen) draws them as before.
let prefs = { ...PREF_DEFAULTS }
vi.mock('../../stores/studyPrefs', () => ({ useStudyPrefs: () => prefs }))

afterEach(() => { prefs = { ...PREF_DEFAULTS } })

function mount(revealed) {
  return render(
    <LangProvider>
      <CardTransition cardKey="kanji_N5_日:f2b" stage="learning" progress={0.4} revealed={revealed}>
        <div>card</div>
      </CardTransition>
    </LangProvider>
  )
}

const drawn = screen => ({
  word: Boolean(screen.container.querySelector('.stage-mark')),
  band: Boolean(screen.container.querySelector('.card-band')),
})

describe('CardTransition — the progress before the answer', () => {
  it('draws the word and the band before the answer by default', async () => {
    expect(drawn(await mount(false))).toEqual({ word: true, band: true })
  })

  it('holds both back until the answer when the switch is off', async () => {
    prefs = { ...PREF_DEFAULTS, stage_before_reveal: false }
    expect(drawn(await mount(false))).toEqual({ word: false, band: false })
    expect(drawn(await mount(true))).toEqual({ word: true, band: true })
  })
})
