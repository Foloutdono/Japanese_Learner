// 版画 — the station's pictures, built (plan 369).
//
//   cd frontend && node scripts/station-art/build.mjs [--only=views,papers,patterns]
//
// Writes public/skin/station/<REV>/ and src/components/chrome/views.json.
// The views are the reading challenge's sceneries (carousel/prints/,
// scripts/sceneries), drawn whole: a picture a gate stands on, in the
// season, by night and by day, for a phone and for the desk. Needs
// Playwright's Chromium, sharp, and a python3 with numpy, scipy and Pillow
// for the two papers (ART_PYTHON names another). Rebuild after the
// sceneries change, or with a change here, under a new REV here and in
// src/skin/art.js and index.css (src/skin/station.test.js holds them equal),
// deleting the old folder in the same commit: a picture is cached for good.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { PRINTS_REV } from '../../carousel/sceneries.js'
import { patterns } from './patterns.mjs'

export const REV = 1

const HERE = dirname(fileURLToPath(import.meta.url))
const FRONT = resolve(HERE, '../..')
// ART_OUT puts them elsewhere, to try something.
const OUT = process.env.ART_OUT || join(FRONT, 'public/skin/station', String(REV))
const SCENERIES = join(FRONT, 'carousel/prints', String(PRINTS_REV))
const only = (process.argv.find(a => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean)
const wants = part => only.length === 0 || only.includes(part)
mkdirSync(OUT, { recursive: true })

// The gates' views, and where the desk's window opens on each: a phone sees
// the whole print; the desk a band of it, drawn at the desk's own size, with
// Fuji at its head and the water at its foot (units from the print's top).
const VIEWS = { river: 366, station: 338, lake: 342, torii: 296 }
const SEASONS = ['spring', 'summer', 'autumn', 'winter']
const HOURS = ['night', 'day']
// Where the train is on its run when the picture is taken.
const TRAIN = 0.45
const FORMS = {
  phone: { w: 780, h: 1492, quality: 78 },
  desk: { w: 1680, h: 1050, quality: 76 },
}

const png = file => `data:image/png;base64,${readFileSync(file).toString('base64')}`

// The sky's own colours, for the moment before the picture has come.
const skyOf = (look, horizon, h) => {
  const at = n => `${(n / h * 100).toFixed(1)}%`
  return `linear-gradient(${look.sky.map(([o, c]) => `${c} ${at(o * horizon)}`).join(', ')}, ${look.ground} ${at(horizon)})`
}

async function views() {
  const { rev } = JSON.parse(readFileSync(join(FRONT, 'src/components/station/print/print.json'), 'utf8'))
  const papers = join(FRONT, 'public/today/print', String(rev))
  const grain = png(join(papers, 'grain.png')), paper = png(join(papers, 'paper.png'))
  const browser = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {})
  const skies = {}
  const jobs = Object.keys(VIEWS).flatMap(view => SEASONS.flatMap(season => HOURS.flatMap(hour => Object.keys(FORMS).map(form => ({ view, season, hour, form })))))
  const draw = async ({ view, season, hour, form }) => {
    const print = `${season}-${hour}`
    const { w, h, train, layers } = JSON.parse(readFileSync(join(SCENERIES, view, `${print}.json`), 'utf8'))
    const { frame, prints } = JSON.parse(readFileSync(join(SCENERIES, view, 'meta.json'), 'utf8'))
    const sky = skyOf(prints[print], frame.horizon, h)
    skies[print] = sky
    const size = FORMS[form], z = size.w / w, top = form === 'phone' ? 0 : -VIEWS[view] * z
    const layer = (body, wide = w, left = 0) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${wide} ${h}" style="position:absolute;left:${left}px;top:0;width:${wide * z}px;height:${h * z}px;overflow:hidden">${body}</svg>`
    const page = await browser.newPage({ viewport: { width: size.w, height: size.h } })
    await page.setContent(`<body style="margin:0;overflow:hidden"><div style="position:absolute;top:${top}px;width:${w * z}px;height:${h * z}px;overflow:hidden;background:${sky}">
      ${layer(layers.sky)}<div style="position:absolute;inset:0 0 ${(h - frame.horizon - 12) * z}px;background:url(${grain}) 0 0/1280px 240px"></div>
      ${layer(layers.back)}${layers.train ? layer(layers.train, 2 * w, (w * train.run / 100 * TRAIN - w) * z) : ''}${layer(layers.front)}
      <div style="position:absolute;inset:0;background:url(${paper}) 0 0/256px 256px"></div></div></body>`)
    await page.waitForTimeout(200)
    await sharp(await page.screenshot()).webp({ quality: size.quality, effort: 6 }).toFile(join(OUT, `${view}-${print}${form === 'desk' ? '-wide' : ''}.webp`))
    await page.close()
  }
  await Promise.all([0, 1, 2].map(async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await draw(job) }))
  await browser.close()
  const kept = Object.fromEntries(Object.keys(skies).sort().map(k => [k, skies[k]]))
  writeFileSync(join(FRONT, 'src/components/chrome/views.json'), `${JSON.stringify({ rev: REV, skies: kept }, null, 2)}\n`)
}

if (wants('patterns')) for (const [name, svg] of Object.entries(patterns())) writeFileSync(join(OUT, `${name}.svg`), svg)
if (wants('papers')) {
  const r = spawnSync(process.env.ART_PYTHON || 'python3', [join(HERE, 'papers.py'), OUT], { stdio: 'inherit' })
  if (r.status !== 0) throw new Error('papers.py failed')
}
if (wants('views')) await views()
