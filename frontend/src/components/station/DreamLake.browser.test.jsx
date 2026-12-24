import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { TodayPrint } from './TodayPrint'
import { DreamFlow } from '../chrome/DreamFlow'
import { previewSkin } from '../../stores/skin'
import { printVars } from './print/usePrint'
import { pose } from './print/dreamTrain'
import { LAKE } from './print/dreamLake'
import PRINT from './print/print.json'
import '../../index.css'

// ── 夢の湖 — Dream lake, alive (plan 360) ────────────────────────
// The place is laid back from the parts it was rendered in, and moved by
// the compositor alone. What these hold is what a part gone astray would
// break: the lake under the dial, the train on its rails, and a phone's
// budget for textures.

let calm = false
beforeEach(() => {
  previewSkin('dream')
  const real = window.matchMedia.bind(window)
  vi.spyOn(window, 'matchMedia').mockImplementation(q => (
    q.includes('prefers-reduced-motion')
      ? { matches: calm, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }
      : real(q)))
})
afterEach(() => { calm = false; previewSkin('station'); vi.restoreAllMocks() })

const CORNER = { u: 1, x: 0, y: 0 }
const at = sel => document.querySelector(sel).getBoundingClientRect()

async function lake(device, { look = 'dream-night', box = CORNER, ...props } = {}) {
  const { w, h } = PRINT.frames[device]
  await render(
    <LangProvider>
      <div style={{ position: 'relative', width: w, height: h, ...printVars(look, device, box) }}>
        <TodayPrint look={look} device={device} {...props} />
      </div>
    </LangProvider>
  )
  await expect.poll(() => document.querySelector('.tpr-lake--in'), { timeout: 5000 }).toBeTruthy()
  return document.querySelector('.tpr-lake')
}

describe('Dream lake behind the gate', () => {
  // The corner was once added twice, so the lake slid off the dial on
  // every frame but the drawn one.
  it('stands its light under the dial on a frame of any size', async () => {
    for (const [device, box, sun] of [['desk', { u: 1.4, x: -30, y: -90 }, [0.435, 0.26]], ['phone', { u: 1, x: 0, y: 40 }, [0.5, 0.267]]]) {
      await lake(device, { box })
      const { cx, cy } = PRINT.frames[device], frame = at('.tpr'), view = at('.tpr-lake')
      expect(Math.abs(view.left + view.width * sun[0] - frame.left - box.x - cx * box.u), device).toBeLessThan(3)
      expect(Math.abs(view.top + view.height * sun[1] - frame.top - box.y - cy * box.u), device).toBeLessThan(3)
      await cleanup()
    }
  })

  // The picture's own camera, said again (scene.py): a point `x` right,
  // `y` away and `z` up stands at f·x/y and f·(3.2 - z)/y of the frame.
  it.each(['phone', 'desk'])('stands the train on its rails, in the picture\'s perspective: %s', async device => {
    calm = true
    await lake(device)
    const { hz, w, h, line } = LAKE[device], view = at('.tpr-lake')
    for (const i of [0, 2]) {
      const s = line.drawn + i * 20.05, p = pose(s)
      const wall = document.querySelector(`.tpr-lake__line .tpr-lake__car[data-car="${i}"] > i`).getBoundingClientRect()
      // Its back, .3 in from the picture's edge, a body's half width to the
      // side the platform sees.
      const x = view.left + w / 2 + (p.x - 1.45 * Math.cos(p.turn)) / (p.y - 1.45 * Math.sin(p.turn)) * line.depth
      expect(Math.abs(wall.right - x), `car ${i}`).toBeLessThan(6)
      const foot = view.top + hz * h + (3.2 - 2.92) / (p.y - 1.45 * Math.sin(p.turn)) * line.depth
      expect(wall.top).toBeLessThan(foot - 20)
      expect(wall.bottom).toBeGreaterThan(foot - 2)
    }
    // Under reduced motion it is the picture, still, once it has come up.
    expect(document.getAnimations().filter(a => a.effect.target.closest('.tpr-lake') && !(a instanceof CSSTransition))).toEqual([])
    expect(document.querySelector('.tpr-lake__wave')).toBeNull()
  })

  it.each([['phone', 'dream-night'], ['phone', 'dream-day'], ['desk', 'dream-night'], ['desk', 'dream-day']])('moves by transform and opacity alone: %s, %s', async (device, look) => {
    const root = await lake(device, { look })
    const moving = document.getAnimations().filter(a => root.contains(a.effect.target))
    const of = sel => moving.filter(a => a.effect.target.closest(sel)).length
    expect(of('.tpr-lake__clouds')).toBe(1)
    expect(of('.tpr-lake__wave')).toBe(5)
    expect(of('.tpr-lake__car')).toBe(LAKE[device].line.cars * (device === 'desk' ? 3 : 2))
    expect(of('.tpr-lake__star')).toBe(look === 'dream-night' ? 2 : 0)
    const kept = new Set(['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'])
    const props = new Set(moving.flatMap(a => a.effect.getKeyframes()).flatMap(Object.keys).filter(k => !kept.has(k)))
    expect([...props]).toEqual([])
  })

  it('leaves the line empty on a day with nothing left', async () => {
    await lake('desk', { train: false })
    expect(document.querySelector('.tpr-lake__car')).toBeNull()
    expect(document.querySelector('.tpr-lake__wave')).toBeTruthy()
  })

  // As the prints are held to it (print/liftPrint.budget.browser.test.js):
  // a box the compositor moves is a texture a phone keeps.
  it.each(['phone', 'desk'])('stays in a phone\'s budget for moving textures: %s', async device => {
    const root = await lake(device)
    const { w, h } = LAKE[device]
    let sum = 0
    for (const el of root.querySelectorAll('.tpr-lake__star--1, .tpr-lake__star--2, .tpr-lake__clouds, .tpr-lake__town, .tpr-lake__wave, .tpr-lake__lamp, .tpr-lake__falling, .tpr-lake__car > i')) sum += el.offsetWidth * el.offsetHeight
    expect(sum / (w * h)).toBeLessThan(5)
  })

  it('rests the ribbons behind it while it hides them', async () => {
    await render(<DreamFlow />)
    const strip = document.querySelector('.dream-flow__strip')
    expect(getComputedStyle(strip).animationName).toBe('dream-flow')
    expect(getComputedStyle(strip).animationPlayState).toBe('running')
    await lake('phone')
    expect(getComputedStyle(strip).animationPlayState).toBe('paused')
  })
})
