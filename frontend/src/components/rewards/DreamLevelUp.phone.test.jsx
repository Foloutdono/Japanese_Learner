import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { XpToast } from './XpToast'
import { LEVEL_CLOCK } from '../../lib/audio/recipes'
import { seedSummary } from '../../stores/profileSummary'
import { previewSkin } from '../../stores/skin'
import * as audio from '../../lib/audio'
import '../../index.css'

// ── 夢 — the level-up in Dream lake (plan 360) ───────────────────
// Another scene on the station's clock (XpToast.browser.test.jsx): the
// foot charges where the road filled, the new figure lands on the ring,
// and each sound hangs on the animation it always did.
vi.mock('../../lib/audio', async o => ({
  ...(await o()), playFareTick: vi.fn(), playLevelCharge: vi.fn(), playLevelBurst: vi.fn(),
}))

const $ = sel => document.querySelector(sel)
const settle = ms => new Promise(r => setTimeout(r, ms))
const css = name => document.getAnimations().find(a => a.animationName === name)
const starts = name => css(name).effect.getComputedTiming().delay / 1000

async function mount(newLevel = 28) {
  document.body.innerHTML = ''
  previewSkin('dream')
  seedSummary({ level: newLevel, xp: 120, xpPrevLevel: 100, xpForNext: 400, username: 'Aiko', cardName: 'Hana', ratingScale: 'simple' })
  await render(
    <LangProvider>
      <XpToast toast={{ id: 1, leveledUp: true, newLevel, amount: 24 }} />
    </LangProvider>
  )
  await settle(30)
}

beforeEach(() => { vi.clearAllMocks() })
afterEach(() => { previewSkin('station') })

describe('a level gained in Dream lake', () => {
  it('is a scene over the page: the level in chrome, the holder\'s name, said once', async () => {
    await mount()
    const scene = $('.levelup--dream.levelup--scene')
    // All of it but the run's own level bar, which fills under it.
    const bar = parseFloat(getComputedStyle(scene).getPropertyValue('--lvlbar-h'))
    // (Less the scrollbar's gutter, which this lane's browser keeps.)
    expect(scene.offsetWidth).toBeGreaterThan(window.innerWidth - 16)
    expect(scene.offsetTop).toBe(0)
    expect(scene.offsetHeight).toBe(window.innerHeight - bar)
    expect($('.levelup__name').textContent).toBe('Hana')
    expect($('.levelup__now').querySelectorAll('.chrome-num__d')).toHaveLength(2)
    expect([...$('.levelup__now').querySelectorAll('.chrome-num__d')].map(d => d.style.getPropertyValue('--d'))).toEqual(['2', '8'])
    // A reader hears the level once: the drawn figures are the picture's.
    const said = [...scene.querySelectorAll('.sr-only')].filter(el => !el.closest('[aria-hidden="true"]')).map(el => el.textContent)
    expect(said).toHaveLength(1)
    expect(said[0]).toContain('28')
  })

  it('holds a level of three digits on its card', async () => {
    await mount(128)
    const card = $('.levelup__plate').offsetWidth
    expect($('.levelup__now').querySelectorAll('.chrome-num__d')).toHaveLength(3)
    expect($('.levelup__now .chrome-num').offsetWidth).toBeLessThanOrEqual(card)
  })

  it('keeps the station\'s clock, which the score is written to', async () => {
    await mount()
    const fill = css('levelup-fill').effect
    const { duration, delay } = fill.getComputedTiming()
    const seconds = offset => (delay + duration * offset) / 1000
    const at = share => fill.getKeyframes().find(k => k.offset > 0 && new DOMMatrix(k.transform).d === share)
    const [empty, full] = [at(0), at(1)]
    expect(seconds(empty.offset)).toBeCloseTo(LEVEL_CLOCK.FILL_FROM, 2)
    expect(seconds(full.offset)).toBeCloseTo(LEVEL_CLOCK.FILL_FROM + LEVEL_CLOCK.FILL_SPAN, 2)
    expect(starts('levelup-ring')).toBeCloseTo(LEVEL_CLOCK.BURST_AT, 3)
  })

  it('is heard: the charge on the foot\'s fill, the burst on the ring', async () => {
    await mount()
    for (const name of ['levelup-fill', 'levelup-ring']) css(name).currentTime = starts(name) * 1000 + 5
    await vi.waitFor(() => {
      expect(audio.playLevelCharge).toHaveBeenCalledTimes(1)
      expect(audio.playLevelBurst).toHaveBeenCalledTimes(1)
    }, { timeout: 3000 })
  })

  it('goes at a tap', async () => {
    await mount()
    const scene = $('.levelup--dream')
    scene.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    await settle(30)
    expect(scene.className).toContain('levelup--leaving')
  })
})
