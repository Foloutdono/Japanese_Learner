import { describe, it, expect, vi, beforeEach } from 'vitest'

// ── 共有 — an image sent on from the shell ─────────────────────
// The recap's and the ticket's image went to navigator.share, which the
// Android WebView lacks, then to an anchor's download, which the WebView
// drops: the screen said "Image saved." and nothing was saved or shared.
// On Android the image now goes straight into the gallery
// (TsujiSaveImagePlugin); where it cannot (iOS, Android 9 and lower, a
// shell built before the plugin) it is handed to the share sheet as a file.

const writeFile = vi.fn()
const share = vi.fn()
const save = vi.fn()

vi.mock('@capacitor/core', () => ({
  registerPlugin: name => (name === 'TsujiSaveImage' ? { save: (...a) => save(...a) } : {}),
}))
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
let platform
beforeEach(async () => {
  vi.resetModules()
  writeFile.mockReset().mockResolvedValue({ uri: 'file:///cache/tsuji.png' })
  share.mockReset().mockResolvedValue({})
  save.mockReset().mockResolvedValue({ uri: 'content://media/external/images/media/1' })
  platform = 'android'
  globalThis.FileReader = Reader
  globalThis.window = { Capacitor: { isNativePlatform: () => true, getPlatform: () => platform } }
  ;({ shareImage } = await import('./platform'))
})

const blob = { type: 'image/png' }

const refused = code => Object.assign(new Error('no'), { code })

describe('shareImage on Android', () => {
  it('saves the image straight into the gallery, with no sheet', async () => {
    await expect(shareImage(blob, 'tsuji.png', 'My week')).resolves.toBe('downloaded')
    expect(save).toHaveBeenCalledWith({ data: 'cG5n', name: 'tsuji.png' })
    expect(share).not.toHaveBeenCalled()
  })

  it.each(['UNSUPPORTED', 'UNIMPLEMENTED'])('hands it to the share sheet where the gallery says %s', async (code) => {
    save.mockRejectedValue(refused(code))
    await expect(shareImage(blob, 'tsuji.png', 'My week')).resolves.toBe('shared')
    expect(share).toHaveBeenCalledWith({ files: ['file:///cache/tsuji.png'], text: 'My week' })
  })

  it('never claims a save that failed', async () => {
    save.mockRejectedValue(new Error('disk full'))
    await expect(shareImage(blob, 'tsuji.png')).resolves.toBe('failed')
    expect(share).not.toHaveBeenCalled()
  })
})

describe('shareImage on iOS', () => {
  beforeEach(() => { platform = 'ios' })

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
