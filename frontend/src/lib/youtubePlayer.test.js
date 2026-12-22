import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

// The IFrame API loader: a script that never arrives rejects, and is
// forgotten, so the next player asks for it again instead of waiting
// on a promise that cannot settle.

function fakeDom() {
  const scripts = []
  const head = {
    appendChild: el => { scripts.push(el); el.parentNode = head },
    removeChild: el => { scripts.splice(scripts.indexOf(el), 1) },
  }
  const document = {
    head,
    createElement: () => {
      const el = { onerror: null, src: '' }
      el.remove = () => head.removeChild(el)
      return el
    },
  }
  return { window: {}, document, scripts }
}

let dom
beforeEach(() => {
  vi.resetModules()
  dom = fakeDom()
  vi.stubGlobal('window', dom.window)
  vi.stubGlobal('document', dom.document)
})
afterEach(() => vi.unstubAllGlobals())

describe('loadYouTubeIframeAPI', () => {
  it('resolves with window.YT once the API calls back', async () => {
    const { loadYouTubeIframeAPI } = await import('./youtubePlayer')
    const loading = loadYouTubeIframeAPI()
    expect(dom.scripts).toHaveLength(1)
    dom.window.YT = { Player: function Player() {} }
    dom.window.onYouTubeIframeAPIReady()
    await expect(loading).resolves.toBe(dom.window.YT)
  })

  it('rejects when the script fails, and asks again on the next call', async () => {
    const { loadYouTubeIframeAPI } = await import('./youtubePlayer')
    const first = loadYouTubeIframeAPI()
    dom.scripts[0].onerror()
    await expect(first).rejects.toThrow()
    await Promise.resolve()
    expect(dom.scripts).toHaveLength(0)

    const second = loadYouTubeIframeAPI()
    expect(second).not.toBe(first)
    expect(dom.scripts).toHaveLength(1)
    dom.window.YT = { Player: function Player() {} }
    dom.window.onYouTubeIframeAPIReady()
    await expect(second).resolves.toBe(dom.window.YT)
  })
})
