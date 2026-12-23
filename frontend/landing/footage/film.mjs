// ── 映像 — the landing page's footage, filmed (plan 283) ─────────
// node landing/footage/film.mjs [scene …] [--phone|--desk] [--look] [--build]
//
//   scene      aujourdhui kana vocabulaire kanji grammaire pratique
//              analyseur examen (all eight by default): config.mjs's CLIPS
//   --phone    the phone's clips only (1080×2340); --desk, the desk's (1440×900)
//   --look     film nothing: a screenshot at each of the scene's looks, in
//              out/looks/, and what can be pressed there, to write a scene
//   --build    build the app again (once built, it is kept in .build/)
//   --dream    the app in Dream lake (plan 358), written as <id>-dream.*
//
// Writes out/<id>.mp4 and out/<id>.jpg (out/<id>-desk.* for the desk),
// which go up to the landing bucket by those names (../README.md,
// "Footage"). Each clip is filmed on the learner scripts/footage_learner.py
// keeps, put back as kept before every clip, on an API this script starts
// for it (DEV_USER_ID, on its own port) and the app built for it
// (mode `footage`: no Supabase project, no service worker), served here.
//
// It needs FOOTAGE_DATABASE_URL (a local database: the backend script
// says which), the backend's Python with its requirements (FOOTAGE_PYTHON,
// or backend/.venv, or python3), ffmpeg and Playwright's Chromium.
import { join } from 'node:path'
import { CLIPS } from '../config.mjs'
import { open } from './browser.mjs'
import { encode, roll, still } from './capture.mjs'
import { hand } from './hand.mjs'
import { OUT, USER, WEB, close, freshApi, log, up } from './serve.mjs'

const MAX_BYTES = 3e6

const argv = process.argv.slice(2)
const flags = new Set(argv.filter(a => a.startsWith('--')))
const named = argv.filter(a => !a.startsWith('--'))
const scenes = named.length ? named : CLIPS.map(c => c.id)
const forms = flags.has('--phone') ? ['phone'] : flags.has('--desk') ? ['desk'] : ['phone', 'desk']
const looking = flags.has('--look')
const skin = flags.has('--dream') ? 'dream' : 'station'
await up({ build: flags.has('--build') })

// ── Each clip ──
let failed = 0
for (const id of scenes) {
  const scene = (await import(`./scenes/${id}.mjs`)).default
  for (const form of forms) {
    const desk = form === 'desk'
    const name = `${scene.id}${skin === 'dream' ? '-dream' : ''}${desk ? '-desk' : ''}`
    await freshApi()
    const { browser, page, v } = await open({ desk, userId: USER, skin })
    const h = hand(page, { desk, looking, shots: join(OUT, 'looks'), label: name })
    try {
      if (scene.prepare) scene.prepare(page, h)
      await page.goto(WEB + scene.start, { waitUntil: 'domcontentloaded' })
      if (desk) await page.mouse.move(v.width * 0.62, v.height * 0.55, { steps: 4 })
      await page.waitForTimeout(4000)
      const stop = looking ? null : await roll(page, v)
      await scene.run(page, h)
      if (stop) {
        const size = { width: v.width * v.scale, height: v.height * v.scale }
        const film = encode(await stop(), join(OUT, `${name}.mp4`), { ...size, crf: desk ? 22 : 23 })
        still(join(OUT, `${name}.mp4`), join(OUT, `${name}.jpg`), size)
        const over = film.bytes > MAX_BYTES ? '  -- over 3 MB: raise its crf' : ''
        log(`${name}: ${film.seconds.toFixed(1)} s, ${(film.bytes / 1e6).toFixed(2)} MB${over}`)
      } else {
        log(`${name}: looked`)
      }
    } catch (e) {
      failed += 1
      await page.screenshot({ path: join(OUT, `${name}-FAILED.png`) }).catch(() => {})
      log(`${name}: FAILED -- ${e.message.split('\n')[0]} (out/${name}-FAILED.png)`)
    }
    await browser.close()
  }
}
close()
process.exit(failed ? 1 : 0)
