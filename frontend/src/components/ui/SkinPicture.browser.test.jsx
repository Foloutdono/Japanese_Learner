import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render } from 'vitest-browser-react'
import { LangProvider } from '../../LangContext'
import { SkinPicture } from './SkinPicture'
import '../../index.css'

// ── The two styles in one picture (plan 358) ─────────────────────
// What the boarding's first question rests on: the picture presents the
// two, it holds nobody while it does, and it ends with both standing.
// (Nothing here reads a colour: each scene carries its own.)
const $ = sel => document.querySelector(sel)
const at = () => $('.skn-pic').dataset.at
const mount = props => render(<LangProvider><div style={{ width: 300, height: 400, display: 'grid' }}><SkinPicture theme="dark" {...props} /></div></LangProvider>)
const windowLeft = () => $('.skn-pic__window').getBoundingClientRect().left - $('.skn-pic').getBoundingClientRect().left

function finish() {
  for (const a of document.getAnimations()) a.finish()
  return new Promise(r => setTimeout(r, 60))
}

beforeEach(() => { document.body.innerHTML = '' })
afterEach(() => { document.documentElement.removeAttribute('data-skin') })

describe('the picture of the two styles', () => {
  it('plays its presentation once, and stands on both, half each', async () => {
    await mount({ at: 'both', intro: true })
    expect(at()).toBe('intro')
    await finish()
    expect(at()).toBe('both')
    expect(document.querySelectorAll('.skn-pic__spark')).toHaveLength(0)
    expect(windowLeft()).toBeCloseTo($('.skn-pic').getBoundingClientRect().width / 2, 0)
  })

  it('gives way to a pick made while it plays', async () => {
    const screen = await mount({ at: 'both', intro: true })
    expect(at()).toBe('intro')
    await screen.rerender(<LangProvider><div style={{ width: 300, height: 400, display: 'grid' }}><SkinPicture theme="dark" at="dream" intro={false} /></div></LangProvider>)
    expect(at()).toBe('dream')
    await finish()
    expect(windowLeft()).toBeLessThanOrEqual(1)
  })

  it('stands still where it is not asked to play', async () => {
    await mount({ at: 'station' })
    expect(at()).toBe('station')
    await finish()
    expect(windowLeft()).toBeGreaterThanOrEqual($('.skn-pic').getBoundingClientRect().width - 1)
  })

  it('takes a tap for the style under it: the half touched, or the other one once one is on', async () => {
    const onPick = vi.fn()
    const screen = await mount({ at: 'both', onPick })
    const box = $('.skn-pic').getBoundingClientRect()
    const tap = x => $('.skn-pic').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: box.left + box.width * x, clientY: box.top + 20 }))
    tap(0.2)
    expect(onPick).toHaveBeenLastCalledWith('station')
    tap(0.8)
    expect(onPick).toHaveBeenLastCalledWith('dream')
    await screen.rerender(<LangProvider><div style={{ width: 300, height: 400, display: 'grid' }}><SkinPicture theme="dark" at="dream" onPick={onPick} /></div></LangProvider>)
    tap(0.8)
    expect(onPick).toHaveBeenLastCalledWith('station')
  })

  it('is a drawing to a reader, and looks the same whatever the app wears', async () => {
    await mount({ at: 'both' })
    expect($('.skn-pic').getAttribute('aria-hidden')).toBe('true')
    const inks = () => [...document.querySelectorAll('.skn *')].map(el => `${el.getAttribute('fill')}|${getComputedStyle(el).fill}|${getComputedStyle(el).stroke}`).join()
    const station = inks()
    document.documentElement.setAttribute('data-skin', 'dream')
    expect(inks()).toBe(station)
  })
})
