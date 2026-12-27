import { useLayoutEffect } from 'react'
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { TodayPrint } from './TodayPrint'
import { DreamFlow } from '../chrome/DreamFlow'
import { previewSkin } from '../../stores/skin'
import { printVars } from './print/usePrint'
import { APART, EYE, noseOn, pose, run, stretch } from './print/dreamTrain'
import { CLOUDS, LAKE, glints, mills } from './print/dreamLake'
import { loadLake } from './print/loadLake'
import PRINT from './print/print.json'
import '../../index.css'

// ── 夢の湖 — Dream lake, alive (plan 360) ────────────────────────
// The place is laid back from the parts it was rendered in, and moved by
// the compositor alone. What these hold is what a part gone astray would
// break: the lake under the dial, the train on its beam, and a phone's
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

  // Its last picture once landed after it was drawn and before it listened:
  // the sky stood empty until something was tapped.
  it('comes up when its pictures land between its drawing and its listening', async () => {
    const held = loadLake('dream-day', 'phone')
    await held.all
    held.done = false
    const Lands = () => { useLayoutEffect(() => { held.done = true }, []); return null }
    await render(<LangProvider><TodayPrint look="dream-day" device="phone" /><Lands /></LangProvider>)
    await expect.poll(() => document.querySelector('.tpr-lake--in'), { timeout: 3000 }).toBeTruthy()
  })

  // The picture's own camera, said again (scene.py): a point `x` right,
  // `y` away and `z` up stands at f·x/y and f·(EYE - z)/y of the frame.
  it.each(['phone', 'desk'])('stands the train on its beam, in the picture\'s perspective: %s', async device => {
    calm = true
    await lake(device)
    const { hz, w, h, line } = LAKE[device], view = at('.tpr-lake')
    for (const i of [0, 2]) {
      const p = pose(line.drawn + i * APART), c = Math.cos(p.turn), n = Math.sin(p.turn)
      const car = document.querySelector(`.tpr-lake__train .tpr-lake__car[data-car="${i}"]:not([data-window="nose"])`).getBoundingClientRect()
      // The next one's nose, on the side the platform sees.
      const [x, y] = [p.x - 1.58 * c + 0.42 * n, p.y - 1.58 * n - 0.42 * c]
      expect(Math.abs(car.right - (view.left + w / 2 + x / y * line.depth)), `car ${i}`).toBeLessThan(2)
      // Its skirt hangs a metre under the beam's top: it holds it.
      const under = z => view.top + hz * h + (EYE - z) / y * line.depth
      expect(car.top).toBeLessThan(under(3.7) - 20)
      expect(car.bottom).toBeGreaterThan(under(3.7 - 1))
    }
    // Under reduced motion it is the picture, still, once it has come up.
    expect(document.getAnimations().filter(a => a.effect.target.closest('.tpr-lake') && !(a instanceof CSSTransition))).toEqual([])
    expect(document.querySelector('.tpr-lake__wave')).toBeNull()
    expect(document.querySelectorAll('.tpr-lake__nose').length).toBe(1)
  })

  // Their blades are drawn here and their masts in the picture: one off the
  // other is a windmill turning in the sky.
  it.each(['phone', 'desk'])('stands the mills\' blades on the picture\'s masts: %s', async device => {
    calm = true
    await lake(device)
    const { hz, w, h } = LAKE[device], view = at('.tpr-lake')
    const drawn = [...document.querySelectorAll('.tpr-lake__mill')].map(el => el.getBoundingClientRect())
    expect(drawn.length).toBe(mills(device).length)
    mills(device).forEach(({ x, up }, i) => {
      expect(Math.abs(drawn[i].left + drawn[i].width / 2 - view.left - w / 2 - x), `mill ${i}`).toBeLessThan(1)
      expect(Math.abs(drawn[i].top + drawn[i].height / 2 - view.top - hz * h + up), `mill ${i}`).toBeLessThan(1)
      expect(drawn[i].left).toBeGreaterThan(view.left)
    })
  })

  it.each([['phone', 'dream-night'], ['phone', 'dream-day'], ['desk', 'dream-night'], ['desk', 'dream-day']])('moves by transform and opacity alone: %s, %s', async (device, look) => {
    const root = await lake(device, { look })
    const night = look === 'dream-night', { cars, laid, nose } = LAKE[device].line
    // The waves and the clouds' other moments are fetched once the lake is up.
    await expect.poll(() => root.querySelectorAll('.tpr-lake__cloud').length, { timeout: 5000 }).toBe(CLOUDS)
    const moving = document.getAnimations().filter(a => root.contains(a.effect.target))
    const of = sel => moving.filter(a => a.effect.target.matches(sel)).length
    expect(of('.tpr-lake__clouds')).toBe(1)
    expect(of('.tpr-lake__cloud')).toBe(CLOUDS)
    expect(of('.tpr-lake__wave')).toBe(5)
    // The train and its nose, each of their layings carried and melted into
    // the next, and what the water gives back of it; by night what it lights
    // too; on the desk, the tiles'.
    expect(of('.tpr-lake__car')).toBe(2 * (cars * laid.length + nose.length) + cars * (1 + (night ? 1 : 0) + (device === 'desk' ? 1 : 0)))
    expect(of('.tpr-lake__glare')).toBe(night ? 4 : 0)
    // In a car: what is far in it, its people a moment and the next, who
    // look up; but down the line, where nobody is seen to.
    expect(of('.tpr-lake__in')).toBe(cars * (3 * laid.length - 2))
    expect(of('.tpr-lake__looks')).toBe(cars * 2 * (laid.length - 2))
    expect(of('.tpr-lake__nose')).toBe(nose.reduce((sum, _, i) => sum + noseOn(stretch(nose, i, LAKE[device].line)).length, 0))
    expect(of('.tpr-lake__glint')).toBe(night ? glints(`lake-night${LAKE[device].name}`).length : 0)
    expect(of('.tpr-lake__gull')).toBe(night ? 0 : 5)
    // The mills turn at every hour, and by night each has its light.
    expect(of('.tpr-lake__rotor')).toBe(mills(device).length)
    expect(of('.tpr-lake__beacon')).toBe(night ? mills(device).length : 0)
    const kept = new Set(['offset', 'computedOffset', 'easing', 'composite', 'transform', 'opacity'])
    const props = new Set(moving.flatMap(a => a.effect.getKeyframes()).flatMap(Object.keys).filter(k => !kept.has(k)))
    expect([...props]).toEqual([])
  })

  // Its cars are joined: each but the lead is drawn from before its own front,
  // under the tail of the one before it; and the last ends in a nose.
  it.each(['phone', 'desk'])('joins its cars, and ends in a tail: %s', async device => {
    calm = true
    const root = await lake(device)
    const { cars } = LAKE[device].line
    const drawn = [...root.querySelectorAll('.tpr-lake__train .tpr-lake__car[data-window]')].filter(el => el.dataset.window !== 'nose')
    const shell = el => el.querySelector(':scope > img').getAttribute('src').match(/car-(\w+)-/)[1]
    const by = Object.fromEntries(drawn.map(el => [el.dataset.car, el]))
    expect(Array.from({ length: cars }, (_, i) => shell(by[i]))).toEqual(['body', ...Array(cars - 2).fill('side'), 'tail'])
    // Laid over one another where they meet, the near one on top.
    for (let i = 0; i + 1 < cars; i++) {
      expect(by[i].getBoundingClientRect().right, `car ${i}`).toBeGreaterThan(by[i + 1].getBoundingClientRect().left + 1)
      expect(by[i + 1].compareDocumentPosition(by[i]) & Node.DOCUMENT_POSITION_FOLLOWING, `car ${i}`).toBeTruthy()
    }
  })

  // The clouds melt one moment into the next, and go no faster than a cloud:
  // a pixel a second at most (they once crossed the lake like cut paper).
  it('keeps a whole cloud under the one that comes, and carries them slowly', async () => {
    const root = await lake('desk')
    await expect.poll(() => root.querySelectorAll('.tpr-lake__cloud').length, { timeout: 5000 }).toBe(CLOUDS)
    const clouds = [...root.querySelectorAll('.tpr-lake__cloud')], all = document.getAnimations()
    const puffs = clouds.map(el => all.find(a => a.effect.target === el))
    const { duration } = puffs[0].effect.getTiming()
    puffs.forEach(a => a.pause())
    for (let t = 0; t < 40; t++) {
      puffs.forEach(a => { a.currentTime = duration + t / 40 * duration })
      expect(Math.max(...clouds.map(el => Number(getComputedStyle(el).opacity))), `at ${t / 40}`).toBeGreaterThan(0.98)
    }
    const drift = all.find(a => a.effect.target.matches('.tpr-lake__clouds'))
    drift.pause()
    drift.currentTime = 0
    const from = at('.tpr-lake__clouds').left
    drift.currentTime = 60_000
    const went = at('.tpr-lake__clouds').left - from
    expect(went).toBeGreaterThan(10)
    expect(went).toBeLessThan(60)
  })

  it('leaves the line empty on a day with nothing left', async () => {
    await lake('desk', { train: false })
    expect(document.querySelector('.tpr-lake__car')).toBeNull()
    await expect.poll(() => document.querySelector('.tpr-lake__wave'), { timeout: 5000 }).toBeTruthy()
  })

  // A picture alone on its layer, laid out with no more points than its file
  // has and in the file's proportions, is kept at the file's own size however
  // near it comes; any other in the train's perspective is drawn again as large
  // as it is ever seen, and a phone dropped the sky and the bars as the train
  // came (2026-12-26). What all of Today then asks of a phone is held by
  // screens/TodayScreen.textures.phone.test.jsx; here, the desk's as well, at
  // twice its layout. A tablet wide enough is drawn the desk's lake.
  it.each([['phone', 'dream-night', 3.5, 70], ['desk', 'dream-night', 2, 150], ['desk', 'dream-day', 2, 150]])('lays its pictures out small and alone, and within a budget: %s, %s', async (device, look, density, most) => {
    const root = await lake(device, { look })
    await expect.poll(() => root.querySelectorAll('.tpr-lake__cloud').length, { timeout: 5000 }).toBe(CLOUDS)
    const files = {}
    const size = async src => (files[src] ??= await createImageBitmap(await (await fetch(src)).blob()))
    const cost = new Map()
    for (const el of root.querySelectorAll('img, .tpr-lake__nose')) {
      const css = getComputedStyle(el), nose = el.matches('.tpr-lake__nose')
      const src = nose ? css.backgroundImage.slice(5, -2) : el.src
      const { width, height } = await size(src)
      const W = width / (nose ? 5 : 1), H = height / (nose ? 3 : 1), w = parseFloat(css.width), h = parseFloat(css.height)
      const name = src.split('/').pop()
      if (!nose) expect(css.backgroundImage, name).toBe('none')
      expect([css.maskImage, css.borderTopWidth, css.borderTopLeftRadius, css.backgroundColor], name).toEqual(['none', '0px', '0px', 'rgba(0, 0, 0, 0)'])
      expect(Math.max(w / W, h / H) * density, `${name} is laid out larger than its file`).toBeLessThanOrEqual(1)
      expect(Math.abs(W * h / w - H), `${name} is out of its proportions`).toBeLessThan(1.5)
      cost.set(el, W * H * 4 / 1e6)
    }
    // At every place on the round, for the train is not all there at once: what
    // is put aside is kept by nobody.
    const { line } = LAKE[device], round = run(line, () => ({}))
    const moving = document.getAnimations().filter(a => a.effect.target.closest('.tpr-lake__line') && !a.effect.target.matches('.tpr-lake__looks'))
    moving.forEach(a => a.pause())
    const there = el => { for (let up = el; !up.matches('.tpr-lake__line'); up = up.parentElement) if (Math.abs(new DOMMatrix(getComputedStyle(up).transform).m41) > 9000) return false; return true }
    const [inLine, still] = [[...cost.keys()].filter(el => el.closest('.tpr-lake__line')), [...cost.keys()].filter(el => !el.closest('.tpr-lake__line'))]
    const sum = els => els.reduce((mb, el) => mb + cost.get(el), 0)
    let peak = 0
    for (let s = line.from; s > line.to - line.cars * APART; s -= 6) {
      for (const a of moving) a.currentTime = Math.max(0, round.when(s) - Number(a.effect.target.dataset.car) * round.behind)
      peak = Math.max(peak, sum(inLine.filter(there)))
    }
    expect(peak).toBeGreaterThan(0)
    expect(sum(still) + peak).toBeLessThan(most)
  })

  it('rests the ribbons behind it while it hides them', async () => {
    await render(<DreamFlow />)
    const strip = document.querySelector('.dream-flow__strip')
    // A box round the drawing: an <svg> itself is moved on the main thread.
    expect(strip).toBeInstanceOf(HTMLElement)
    expect(getComputedStyle(strip).animationName).toBe('dream-flow')
    expect(getComputedStyle(strip).animationPlayState).toBe('running')
    await lake('phone')
    expect(getComputedStyle(strip).animationPlayState).toBe('paused')
    // And put away: they are four screens of a phone's memory.
    await expect.poll(() => getComputedStyle(strip).visibility, { timeout: 3000 }).toBe('hidden')
  })
})
