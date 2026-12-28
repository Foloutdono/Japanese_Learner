// 図書館: the analyser's video library, gone down, and a video of it
// opened on its lines.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// The library's videos are samples (scripts/footage_learner.py, VIDEOS):
// each shows a picture of ours, by the name its id carries, and nothing
// is asked of YouTube.
const FRONT = new URL('../../../', import.meta.url).pathname
const drawn = name => join(FRONT, 'carousel/content/pictures', `${name}.webp`)
const view = name => join(FRONT, 'public/skin/station/1', `${name}-wide.webp`)
const PICTURES = {
  mise: drawn('mise'), gohan: drawn('hirugohan'), ocha: drawn('nomimono'), taihen: drawn('taihen'),
  souji: drawn('souji'), school: drawn('scenes/first-class-2-ask'), rouka: drawn('scenes/first-class-6-ask'),
  fuji: view('lake-winter-day'), station: view('station-autumn-night'), haru: view('station-spring-day'), torii: view('torii-spring-day'), kawa: view('river-summer-day'),
}

// The library: beside the video's intake on the desk; on the phone under
// it, in the sheet ＋ and Video open, gone down to with a breath left
// over its title.
async function shelf(page, h, { pause }) {
  if (h.desk) return h.press(page.getByRole('radio', { name: h.t.sourceVideo }).or(page.getByRole('tab', { name: h.t.sourceVideo })), { pause, after: 1200 })
  await h.press(page.locator('button.anl-entry__add'), { pause, after: 1000 })
  await h.press(page.locator('button.anl-way').nth(1), { pause, after: 1600 })
  await page.locator('.anl-lib').evaluate((e, smooth) => { e.style.scrollMarginTop = '14px'; e.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'instant' }) }, pause > 100)
  await h.beat(1200)
}

export default {
  id: 'bibliotheque',
  start: '/dictionary/analyzer',
  prepare(page) {
    return page.context().route(/ytimg\.com|youtube\.com|youtube-nocookie\.com/, route => {
      const picture = PICTURES[route.request().url().match(/\/vi\/_*([a-z]+)\//)?.[1]]
      return picture ? route.fulfill({ contentType: 'image/webp', body: readFileSync(picture) }) : route.abort()
    })
  },
  async still(page, h) {
    await shelf(page, h, { pause: 100 })
  },
  async run(page, h) {
    await h.beat(1400)
    await shelf(page, h, { pause: 700 })
    await h.beat(1200)
    // YouTube's player is out of reach here: its frame shows the video's
    // own picture.
    const item = page.locator('.anl-lib__item').nth(2)
    const picture = await item.locator('img').getAttribute('src')
    await page.addStyleTag({ content: `.video-player__frame, .video-player__frame > * { background: #000 url('${picture}') center / cover no-repeat !important; }` })
    await h.press(item, { pause: 900, after: 2600 })
    await h.press(page.locator('.tok--unknown'), { after: 2600 })
    await h.look('opened')
    await page.keyboard.press('Escape')
    await h.beat(700)
    await h.press(page.locator('button.stage__leave, .anl-bar__leave').or(page.getByRole('button', { name: h.t.analyzerTitle, exact: true })), { after: 2200 })
    await h.look('home')
  },
}
