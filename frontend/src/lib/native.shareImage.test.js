import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── 共有 — an image sent on from the shell ─────────────────────
// The recap's and the ticket's image went to navigator.share, which the
// Android WebView lacks, then to an anchor's download, which the WebView
// drops: the screen said "Image saved." and nothing was saved or shared.
// In the shell the image is written to the cache and handed to the
// Share plugin as a file.

const writeFile = vi.fn()
const share = vi.fn()

vi.mock('@capacitor/core', () => ({ registerPlugin: () => ({}) }))
vi.mock('@capacitor/app', () => ({ App: {} }))
vi.mock('@capacitor/local-notifications', () => ({ LocalNotifications: {} }))
vi.mock('@capacitor/browser', () => ({ Browser: {} }))
vi.mock('@capacitor/filesystem', () => ({
  Filesystem: { writeFile: (...a) => writeFile(...a) },
  Directory: { Cache: 'CACHE' },
}))
vi.mock('@capacitor/share', () => ({ Share: { share: (...a) => share(...a) } }))
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: {} }))
vi.mock('@capacitor/status-bar', () => ({ StatusBar: {}, Style: {} }))

class Reader {
  readAsDataURL() { this.result = 'data:image/png;base64,cG5n'; this.onload() }
}

let shareImage
beforeEach(async () => {
  vi.resetModules()
  writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/tsuji.png' })
  share.mockReset().mockResolvedValue({})
  globalThis.FileReader = Reader
  globalThis.window = { Capacitor: { isNativePlatform: () => true, getPlatform: () => 'android' } }
  ;({ shareImage } = await import('./platform'))
})

const blob = { type: 'image/png' }

describe('shareImage in the shell', () => {
  it('writes the image to the cache and shares it as a file', async () => {
    await expect(shareImage(blob, 'tsuji.png', 'My week')).resolves.toBe('shared')
    expect(writeFile).toHaveBeenCalledWith({ path: 'tsuji.png', data: 'cG5n', directory: 'CACHE' })
    expect(share).toHaveBeenCalledWith({ files: ['file:///cache/tsuji.png'], text: 'My week' })
  })

  it('reads a dismissed sheet as cancelled', async () => {
    share.mockRejectedValue(new Error('Share canceled'))
    await expect(shareImage(blob, 'tsuji.png')).resolves.toBe('cancelled')
  })

  it('never claims a download it could not make', async () => {
    writeFile.mockRejectedValue(new Error('disk'))
    await expect(shareImage(blob, 'tsuji.png')).resolves.toBe('failed')
  })
})
