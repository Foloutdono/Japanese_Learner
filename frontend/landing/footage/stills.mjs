// ── The app in Dream lake, photographed for the landing page (plan 360) ──
// node landing/footage/stills.mjs [scene …] [--phone|--desk] [--lang=fr] [--theme=dark] [--build]
//
// One picture a feature, taken in each scene's still(): on the phone and
// on the desk, by night and by day, in each of the page's languages.
// They stand in the page's frame while it is in Dream lake, under the
// scene's own clip (film.mjs --dream), which the bucket serves: written to
// public/landing/app/<lang>/<id>[-desk]-<night|day>.webp and committed.
// Retake them when a screen they show changes. It needs what film.mjs needs.
import { execFileSync } from 'node:child_process'
import { mkdirSync, statSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { CLIPS, PAGES } from '../config.mjs'
import { open } from './browser.mjs'
import { hand } from './hand.mjs'
import { OUT, USER, WEB, close, freshApi, log, up } from './serve.mjs'

const argv = process.argv.slice(2)
const flags = new Set(argv.filter(a => a.startsWith('--')))
const pick = (name, all) => { const f = argv.find(a => a.startsWith(`--${name}=`)); return f ? [f.split('=')[1]] : all }
const named = argv.filter(a => !a.startsWith('--'))
const scenes = await Promise.all((named.length ? named : CLIPS.map(c => c.id)).map(async id => (await import(`./scenes/${id}.mjs`)).default))
const forms = flags.has('--phone') ? ['phone'] : flags.has('--desk') ? ['desk'] : ['phone', 'desk']
const DIR = new URL('../../public/landing/app/', import.meta.url).pathname
// Twice the size the page shows them at, and no more.
const WIDTH = { phone: 600, desk: 1280 }

await up({ build: flags.has('--build') })
await freshApi()
let failed = 0
// Nothing is rated, so no picture moves the learner another one shows;
// the gate is taken first all the same, before a run is opened.
const looks = pick('lang', Object.keys(PAGES)).flatMap(lang => pick('theme', ['dark', 'light']).flatMap(theme => forms.map(form => ({ lang, theme, form }))))
async function take({ lang, theme, form }) {
  const desk = form === 'desk'
  mkdirSync(join(DIR, lang), { recursive: true })
  for (const scene of scenes) {
    const name = `${scene.id}${desk ? '-desk' : ''}-${theme === 'dark' ? 'night' : 'day'}`
    const { browser, page } = await open({ desk, userId: USER, skin: 'dream', theme, lang })
    const h = hand(page, { desk, shots: OUT, label: name, lang })
    const png = join(OUT, `${lang}-${name}.png`)
    try {
      if (scene.prepare) scene.prepare(page, h)
      await page.goto(WEB + scene.start, { waitUntil: 'load' })
      if (scene.up) await page.locator(scene.up).waitFor({ state: 'attached' })
      await page.waitForTimeout(2600)
      await scene.still(page, h)
      if (desk) await page.mouse.move(1, 899)
      await page.addStyleTag({ content: '#footage-hand{display:none}' })
      await page.waitForTimeout(500)
      await page.screenshot({ path: png })
      const out = join(DIR, lang, `${name}.webp`)
      execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', png, '-vf', `scale=${WIDTH[form]}:-2:flags=lanczos`, '-c:v', 'libwebp', '-quality', '80', '-compression_level', '6', out])
      unlinkSync(png)
      log(`${lang}/${name}: ${(statSync(out).size / 1000).toFixed(0)} KB`)
    } catch (e) {
      failed += 1
      await page.screenshot({ path: join(OUT, `${lang}-${name}-FAILED.png`) }).catch(() => {})
      log(`${lang}/${name}: FAILED -- ${e.message.split('\n')[0]}`)
    }
    // What it made to be photographed, put away (duels.mjs).
    scene.done?.(page, h)
    await browser.close()
  }
}
await Promise.all([0, 1, 2].map(async () => { for (let l = looks.shift(); l; l = looks.shift()) await take(l) }))
close()
process.exit(failed ? 1 : 0)
