import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The node lane has no DOM: a window and a head that keep the scripts
// they are handed are all the loader touches.
function stubPage() {
  const scripts = []
  const head = {
    appendChild(script) {
      scripts.push(script)
      script.remove = () => scripts.splice(scripts.indexOf(script), 1)
    },
  }
  vi.stubGlobal('window', {})
  vi.stubGlobal('document', { head, createElement: () => ({}) })
  return scripts
}

describe('loadYouTubeIframeAPI', () => {
  let load
  let scripts

  beforeEach(async () => {
    vi.resetModules()
    scripts = stubPage()
    ;({ loadYouTubeIframeAPI: load } = await import('./youtubePlayer.js'))
  })

  afterEach(() => vi.unstubAllGlobals())

  it('resolves once the API says it is ready, and loads the script once', async () => {
    const first = load()
    const second = load()
    expect(second).toBe(first)
    expect(scripts).toHaveLength(1)
    window.YT = { Player: function Player() {} }
    window.onYouTubeIframeAPIReady()
    await expect(first).resolves.toBe(window.YT)
  })

  it('rejects when the script fails, and the next call asks again', async () => {
    const failed = load()
    scripts[0].onerror()
    await expect(failed).rejects.toThrow('youtube_api_unavailable')
    expect(scripts).toHaveLength(0)

    const retry = load()
    expect(retry).not.toBe(failed)
    expect(scripts).toHaveLength(1)
    window.YT = { Player: function Player() {} }
    window.onYouTubeIframeAPIReady()
    await expect(retry).resolves.toBe(window.YT)
  })
})
