import { describe, it, expect, onTestFinished } from 'vitest'
import { cleanup, render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { TodayPrint } from './TodayPrint'
import { printVars } from './print/usePrint'
import PRINT from './print/print.json'
import '../../index.css'

// ── 浮世絵 — the print behind the gate (plans 205, 206) ──────────
// The print is fetched from public/today/print/ (the real files, served
// as the app serves them) and laid in its layers; on a day with nothing
// left the last train has gone from the viaduct.

const settle = (ms = 60) => new Promise(r => setTimeout(r, ms))

async function print(props) {
  const screen = await render(
    <LangProvider>
      <div style={{ position: 'relative', width: 390, height: 746 }}>
        <TodayPrint look="autumn-night" device="phone" {...props} />
      </div>
    </LangProvider>
  )
  await expect.poll(() => screen.container.querySelector('.tpr__art--in'), { timeout: 5000 }).toBeTruthy()
  await settle()
  return screen
}

describe('the print of the hour', () => {
  it('lays the print in its layers, the train on its own', async () => {
    const screen = await print({})
    expect(screen.container.querySelectorAll('.tpr__layer')).toHaveLength(3)
    expect(screen.container.querySelector('.tpr__rail .tpr__train')).toBeTruthy()
  })

  it('has the last train gone on a day with nothing left', async () => {
    const screen = await print({ train: false })
    expect(screen.container.querySelectorAll('.tpr__layer')).toHaveLength(3)
    expect(screen.container.querySelector('.tpr__rail')).toBeNull()
  })

  it('fetches nothing before the frame has said which print it takes', async () => {
    const screen = await render(<LangProvider><TodayPrint look="autumn-night" device={null} /></LangProvider>)
    await settle(200)
    expect(screen.container.querySelector('.tpr__art--in')).toBeNull()
  })

  // Dream lake's view (plan 360): the picture at the print's corner, and
  // over it what moves. The corner was once added twice, so the lake slid
  // off the dial on every frame but the drawn one, and the stars and the
  // water's light were spans no rule drew.
  async function lake(device, box) {
    document.documentElement.setAttribute('data-skin', 'dream')
    onTestFinished(() => document.documentElement.removeAttribute('data-skin'))
    await render(
      <LangProvider>
        <div style={{ position: 'relative', width: 390, height: 746, ...printVars('dream-night', device, box) }}>
          <TodayPrint look="dream-night" device={device} />
        </div>
      </LangProvider>
    )
    const at = sel => document.querySelector(sel).getBoundingClientRect()
    return { at, frame: at('.tpr') }
  }

  it('stands Dream lake\'s light under the dial on a frame of any size', async () => {
    for (const [device, box, sun] of [['desk', { u: 1.4, x: -30, y: -90 }, [0.435, 0.26]], ['phone', { u: 1, x: 0, y: 40 }, [0.5, 0.267]]]) {
      const { at, frame } = await lake(device, box)
      const { cx, cy } = PRINT.frames[device]
      const view = at('.tpr-lake__view')
      expect(Math.abs(view.left + view.width * sun[0] - frame.left - box.x - cx * box.u), device).toBeLessThan(3)
      expect(Math.abs(view.top + view.height * sun[1] - frame.top - box.y - cy * box.u), device).toBeLessThan(3)
      await cleanup()
    }
  })

  it('moves its stars over the sky and its glints inside the water', async () => {
    const { at } = await lake('phone', { u: 1, x: 0, y: 0 })
    const [view, stars, light] = [at('.tpr-lake__view'), at('.tpr-lake__stars'), at('.tpr-lake__light')]
    expect(view.width / view.height).toBeCloseTo(390 / 844, 2)
    for (const r of [stars, light]) {
      expect(r.width).toBeCloseTo(view.width, 0)
      expect(r.height).toBeGreaterThan(100)
    }
    expect(stars.bottom).toBeLessThan(light.top)
    expect(light.bottom).toBeLessThan(view.bottom)
    expect(getComputedStyle(document.querySelector('.tpr-lake__stars')).animationName).toBe('dream-twinkle')
    const glint = getComputedStyle(document.querySelector('.tpr-lake__light'), '::before')
    expect(glint.animationName).toBe('dream-glint')
    expect(glint.clipPath).toContain('polygon')
  })
})
