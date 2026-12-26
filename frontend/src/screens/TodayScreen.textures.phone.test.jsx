import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cdp } from 'vitest/browser'
import { render } from 'vitest-browser-react'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { LangProvider } from '../LangContext'
import { previewSkin } from '../stores/skin'
import '../index.css'

// ── What Today asks of a phone's memory, in Dream lake (2026-12-26) ──
// A phone has room for about a hundred megabytes of textures and drops the
// rest: the sky, the train and the bars flickered as the train came in, twice,
// the second time because only the lake had been measured, at a computer's
// density, by the size its parts are laid out at. So this is the whole screen,
// bars and all, by the layers Chromium says it has made of it, each priced at
// the densest phone's.
//
// A layer that is one picture and nothing else is kept at its file's size,
// whatever is done to it, as long as it is laid out with no more points than
// the file has and in the file's own proportions. Any other is drawn again as
// large as it is ever seen, and in the train's perspective that is a screen or
// two each: nothing but pictures may stand there. All of it is counted, every
// laying of every car, though most are put aside at any one time. A change that
// needs more than this makes its picture smaller, it does not raise the figure.
//
// And nothing may keep the main thread drawing: each time it hands the page
// over, the layers it touched are kept twice while the new ones are drawn, so
// a page that fits stopped does not fit running. The mills and the gulls were
// <svg>s turned by a transform, which Chromium does not give its compositor:
// they had the page handed over at every frame, and the train's cars went
// without their sides for a second at a time, the third time round.

const DENSITY = 3.5
const MOST = 90
// What is there the whole time, train or none: what it has to come in beside.
const ALWAYS = 42

const LANES = [
  { id: 's~kanji~N4~kanji.flashcard.f2b', kind: 'section', source: 'kanji', deck: 'N4', mode: 'kanji.flashcard.f2b', due: 9 },
  { id: 's~vocab~N5~vocab.flashcard.f2b', kind: 'section', source: 'vocab', deck: 'N5', mode: 'vocab.flashcard.f2b', due: 8 },
]
vi.mock('../stores/today', () => ({
  useTodaySummary: () => ({ data: { total: 17, lanes: LANES, next_due: null, pace: { target: 10, newToday: 4, remaining: 6 } }, failed: false }),
  refreshToday: vi.fn(), refetchToday: vi.fn(async () => {}), seedTodaySummary: vi.fn(),
}))
vi.mock('../stores/profileSummary', async o => ({ ...(await o()),
  useProfileSummary: () => ({ username: 'Aiko', week: [], streak: 3, level: 12 }), refreshSummary: vi.fn(async () => {}),
}))
vi.mock('../lib/api', async o => ({ ...(await o()), apiJson: async () => ({}) }))
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: { access_token: 'tok', user: { id: 'u1' } } } }) } },
}))
vi.mock('../lib/track', () => ({ track: vi.fn(), flush: vi.fn() }))

const { default: TodayScreen } = await import('./TodayScreen')
const { Shell } = await import('../components/chrome/Shell')

beforeEach(() => previewSkin('dream'))
afterEach(() => { previewSkin('station'); document.documentElement.removeAttribute('data-theme') })

// Said of a layer's own element, in the page.
const ABOUT = `function () {
  if (this.nodeType !== 1) return null
  const css = getComputedStyle(this), nose = this.matches('.tpr-lake__nose')
  const one = this.tagName === 'IMG' || nose
  const bare = css.maskImage === 'none' && css.borderTopWidth === '0px' && css.borderTopLeftRadius === '0px' && css.paddingTop === '0px'
    && css.boxShadow === 'none' && css.filter === 'none' && css.backgroundColor === 'rgba(0, 0, 0, 0)' && (nose || css.backgroundImage === 'none')
  return {
    name: this.tagName.toLowerCase() + '.' + (this.getAttribute('class') ?? '') + (this.src ? ' ' + this.src.split('/').pop() : ''),
    line: Boolean(this.closest('.tpr-lake__line')),
    picture: one && { bare, laid: [parseFloat(css.width), parseFloat(css.height)], src: nose ? css.backgroundImage.slice(5, -2) : this.src, across: nose ? 5 : 1, down: nose ? 3 : 1 },
  }
}`

// The page's layers as they were last told, read by `read()`. Listened to once:
// they are told when the page is laid out again, and never twice alike.
async function layers() {
  const page = cdp()
  let seen = []
  // The session is made by the first word to it: listened to before, it says nothing.
  await page.send('DOM.enable')
  const hear = e => { if (e.layers) seen = e.layers }
  page.on('LayerTree.layerTreeDidChange', hear)
  await page.send('LayerTree.enable')
  const files = {}
  const sizeOf = async src => {
    files[src] ??= createImageBitmap(await (await fetch(src)).blob()).then(b => [b.width, b.height])
    return files[src]
  }
  const read = async () => (await Promise.all(seen.filter(l => l.drawsContent && l.backendNodeId).map(async ({ backendNodeId, width, height }) => {
    const { object } = await page.send('DOM.resolveNode', { backendNodeId }).catch(() => ({}))
    const said = object && await page.send('Runtime.callFunctionOn', { objectId: object.objectId, returnByValue: true, functionDeclaration: ABOUT })
    const about = said?.result?.value
    // The page itself, which paints nothing here (and the runner's own).
    if (object?.className === 'HTMLDocument') return null
    const { node } = about ? {} : await page.send('DOM.describeNode', { backendNodeId })
    // One colour from edge to edge costs no texture: the sheet under the lake.
    if (node?.pseudoType === 'after' && height > innerHeight * 0.9 && getComputedStyle(document.body, '::after').backgroundImage === 'none') return null
    if (about?.picture) {
      const [w, h] = await sizeOf(about.picture.src)
      about.picture.file = [w / about.picture.across, h / about.picture.down]
    }
    const [w, h] = about?.picture ? about.picture.file : [width * DENSITY, height * DENSITY]
    return { name: node ? `::${node.pseudoType}` : '', ...about, mb: w * h * 4 / 1e6 }
  }))).filter(Boolean)
  const done = async () => {
    await page.send('LayerTree.disable')
    page.off('LayerTree.layerTreeDidChange', hear)
  }
  return { read, done }
}

describe('Today in Dream lake, on a phone', () => {
  it.each(['dark', 'light'])('keeps every picture at its file\'s size, and all of them within a phone\'s memory: %s', async theme => {
    document.documentElement.setAttribute('data-theme', theme)
    localStorage.setItem('jp-theme', theme)
    await render(
      <LangProvider>
        <MemoryRouter initialEntries={['/today']}>
          <Routes><Route element={<Shell />}><Route path="/today" element={<TodayScreen />} /></Route></Routes>
        </MemoryRouter>
      </LangProvider>
    )
    await expect.poll(() => document.querySelectorAll('.tpr-lake--in .tpr-lake__wave').length, { timeout: 8000 }).toBe(5)
    // What stood there until the lake was up is put away.
    await expect.poll(() => getComputedStyle(document.body, '::before').visibility, { timeout: 3000 }).toBe('hidden')
    // Told while the page was still being laid out, some have no layer yet.
    const there = document.querySelectorAll('.tpr-lake img, .tpr-lake__nose, .tdy-dial__glow').length
    const { read, done } = await layers()
    let all = []
    await expect.poll(async () => (all = await read()).filter(l => l.picture).length, { timeout: 15000 }).toBe(there)
    await done()
    expect(document.querySelector('.tpr-lake').dataset.time).toBe(theme === 'dark' ? 'night' : 'day')
    // What goes on for good is the compositor's to move, whole.
    const endless = document.getAnimations().filter(a => a.effect.getTiming().iterations === Infinity && a.playState === 'running')
    expect(endless.length).toBeGreaterThan(40)
    for (const { effect } of endless) {
      const { target, pseudoElement } = effect, name = `${target.tagName}.${target.getAttribute('class')}${pseudoElement ?? ''}`
      const moved = new Set(effect.getKeyframes().flatMap(k => Object.keys(k)).filter(k => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)))
      expect([...moved].filter(k => !['transform', 'opacity', 'translate', 'rotate', 'scale'].includes(k)), `${name} is redrawn as it goes`).toEqual([])
      if (target instanceof SVGElement) expect([...moved], `${name} is an <svg>, moved on the main thread: put it in a box`).toEqual(['opacity'])
    }
    const pictures = all.filter(l => l.picture)
    expect(there).toBeGreaterThan(80)

    // Nothing but pictures in the train's perspective.
    expect(all.filter(l => l.line && !l.picture).map(l => l.name)).toEqual([])
    for (const { name, picture: { bare, laid: [w, h], file: [W, H] } } of pictures) {
      expect(bare, `${name} has something painted with it`).toBe(true)
      expect(Math.max(w * DENSITY / W, h * DENSITY / H), `${name} is laid out larger than its file`).toBeLessThanOrEqual(1)
      expect(Math.abs(W * h / w - H), `${name} is laid out out of its proportions`).toBeLessThan(1.5)
    }
    for (const [held, most] of [[all, MOST], [all.filter(l => !l.line), ALWAYS]]) {
      const sum = held.reduce((mb, l) => mb + l.mb, 0)
      expect(sum, held.sort((a, b) => b.mb - a.mb).slice(0, 8).map(l => `${l.mb.toFixed(1)} ${l.name}`).join(', ')).toBeLessThan(most)
    }
  }, 40000)
})
