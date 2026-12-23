// 夢の湖 — Dream lake's pictures, built (plan 358).
//
//   cd frontend && node scripts/dream-lake/build.mjs [--only=lake,grounds,disc,mark,figures,trains,station]
//
// Writes public/skin/dream/<REV>/. Needs g++ (the sky), a python3 with
// bpy (Blender as a module, for the lakes alone), numpy, scipy and Pillow
// (DREAM_PYTHON names another), and Playwright's Chromium, which sets the
// type, the train's paint and the masks. The
// scene is deterministic; the encoder is not held to a byte, so rebuild
// only with a change to the pictures, under a new REV here and in
// src/skin/art.js (src/skin/art.test.js holds the two equal), deleting
// the old folder in the same commit: a picture is cached for good.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium } from 'playwright'
import { MARK_INK, MARK_ROAD } from '../../src/components/ui/markPaths.js'

export const REV = 2

const HERE = dirname(fileURLToPath(import.meta.url))
const FRONT = resolve(HERE, '../..')
const OUT = join(FRONT, 'public/skin/dream', String(REV))
const FACES = join(FRONT, 'node_modules/@fontsource')
const python = process.env.DREAM_PYTHON || 'python3'
const only = (process.argv.find(a => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean)
const wants = part => only.length === 0 || only.includes(part)

const work = mkdtempSync(join(tmpdir(), 'dream-lake-'))
mkdirSync(OUT, { recursive: true })

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd: work, stdio: 'inherit' })
  if (r.status !== 0) throw new Error(`${cmd} ${args[0]} failed`)
}
const art = (...args) => run(python, [join(HERE, 'art.py'), ...args])

// The Japanese slices the sign's kana are in, as faces.
function faces(family, slug, weight, text) {
  const ranges = JSON.parse(readFileSync(join(FACES, slug, 'unicode.json'), 'utf8'))
  const has = (range, cp) => range.split(',').some(r => {
    const [a, b = a] = r.trim().replace(/^U\+/i, '').split('-')
    return cp >= parseInt(a, 16) && cp <= parseInt(b, 16)
  })
  const cps = [...text].map(ch => ch.codePointAt(0))
  return Object.entries(ranges).filter(([, range]) => cps.some(cp => has(range, cp))).map(([key, range]) => {
    const file = pathToFileURL(join(FACES, slug, 'files', `${slug}-${key.replace(/[[\]]/g, '')}-${weight}-normal.woff2`))
    return `@font-face { font-family: ${family}; font-weight: 700; src: url(${file}); unicode-range: ${range}; }`
  }).join('\n')
}

const browser = await chromium.launch(existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {})
const page = await browser.newPage()
async function print(name, width, height, html) {
  const file = join(work, `${name}.html`)
  writeFileSync(file, html)
  await page.setViewportSize({ width, height })
  await page.goto(pathToFileURL(file).href)
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(work, `${name}.png`) })
}

try {
  if (wants('lake')) {
    const type = (file, text) => readFileSync(join(HERE, file), 'utf8')
      .replace('FONTS', pathToFileURL(join(FACES, 'm-plus-rounded-1c/files')).href)
      .replace('FACES', faces('Rounded', 'm-plus-rounded-1c', 800, text))
    await print('sign', 930, 420, type('sign.html', 'つじかなん'))
    // The train's paint: each part in its colours, lit, and its glass.
    for (const [part, width, height] of [['side', 3900, 560], ['head', 3900, 560], ['head-turned', 3900, 560], ['face', 1160, 1120]]) {
      for (const as of ['paint', 'lit', 'glass']) await print(`${part}-${as}`, width, height, type('livery.html', 'つじ').replaceAll("'PART'", `'${part}'`).replace("'AS'", `'${as}'`))
    }
    run('g++', ['-O3', '-march=native', '-ffast-math', '-fopenmp', '-o', 'sky', join(HERE, 'sky.cpp')])
    // The three frames: Today's on a phone and at the desk, and the public
    // page's front (landing/dream.css), where the words have the sky and the
    // train comes in from the left (turned). In Today's, the disc (sx, sy)
    // stands on the dial's centre (components/station/print/dreamLake.js);
    // the horizon (hz) is low, so that the place fills what the dial, the
    // missions and Depart leave open. The rest is where things stand in it,
    // in metres: scene.py.
    const frames = {
      'lake-*': [1080, 2337, 128, ['f=.498', 'hz=.712', 'sx=.5', 'sy=.267'],
        ['edge=8.2', 'sign=2.02', 'signy=7.3', 'lamp=-2.95', 'lampy=7.4', 'head=6', 'fuji=1100']],
      'lake-*-wide': [1920, 1200, 128, ['f=.9', 'hz=.742', 'sx=.435', 'sy=.26'],
        ['edge=9.6', 'sign=3.9', 'signy=8.4', 'lamp=6.62', 'lampy=8.6', 'lampz=2.42', 'bench=1.2', 'benchy=8.2', 'head=3.5', 'fuji=900']],
      'front-*': [1920, 1080, 128, ['f=.9', 'hz=.735', 'sx=.74', 'sy=.36', 'cl=.3'],
        ['turned=1', 'off=6', 'edge=9.6', 'sign=.95', 'signy=8.4', 'lamp=7.75', 'lampy=8.6', 'lampz=2.42', 'head=3', 'fuji=1150', 'fujih=1050', 'bench=3.6', 'benchy=8.2']],
    }
    for (const [name, day, exposure, bloom] of [['night', '0', '1.0', '.22'], ['day', '1', '.96', '.07']]) {
      for (const [frameName, [width, height, samples, frame, place]] of Object.entries(frames)) {
        const size = [width, height].map(String)
        const air = [day, ...frame, `ar=${width / height}`]
        run('./sky', ['env', 'env.bin', '2048', '1024', ...air])
        run('./sky', ['view', 'view.bin', ...size, ...air])
        run(python, [join(HERE, 'scene.py'), 'lake.bin', ...size, String(samples), day, ...frame, ...place])
        art('finish', 'lake.bin', join(OUT, `${frameName.replace('*', name)}.webp`), exposure, bloom)
      }
    }
  }
  if (wants('grounds')) art('grounds', OUT)
  if (wants('disc')) art('disc', join(OUT, 'disc.webp'))
  // What stands in chrome is drawn white on black first: a mask art.py
  // blows up and lights.
  const mask = (name, w, h, html) => print(name, w, h, `<meta charset="utf-8"><body style="margin:0;background:#000;color:#fff">${html}`)
  if (wants('mark')) {
    const drawn = d => `<svg viewBox="-60 -20 1120 1120" width="900" height="900"><path fill="#fff" d="${d}"/></svg>`
    await mask('ink', 900, 900, drawn(MARK_INK))
    await mask('road', 900, 900, drawn(MARK_ROAD))
    art('mark', 'ink.png', 'road.png', join(OUT, 'mark.webp'))
  }
  if (wants('figures')) {
    const face = pathToFileURL(join(FACES, 'zen-dots/files/zen-dots-latin-400-normal.woff2'))
    const one = n => `<b style="display:inline-block;width:460px;text-align:center;font:400 380px/520px Dots">${n}</b>`
    await mask('figures', 4600, 520, `<style>@font-face{font-family:Dots;src:url(${face})}</style><div style="white-space:nowrap;font-size:0">${[...'0123456789'].map(one).join('')}</div>`)
    art('figures', 'figures.png', join(OUT, 'figures.webp'))
  }
  if (wants('trains')) {
    await mask('train', 1200, 260, '<svg viewBox="0 0 1200 260" width="1200" height="260"><path fill="#fff" d="M20 60 Q20 36 46 36 L820 36 C930 36 1010 74 1082 122 C1130 154 1182 186 1182 204 Q1182 222 1150 222 L46 222 Q20 222 20 196 Z"/></svg>')
    art('train', 'train.png', join(OUT, 'train.webp'), '8fe01a', 'ffe39a')
    art('train', 'train.png', join(OUT, 'train-rival.webp'), 'ff5a3c', 'fff1ec')
  }
  // The station's half of the two styles' picture (components/ui/
  // SkinScene.jsx): its own print, a spring noon and a spring night, taken
  // from the app as it draws it standing still (the train halfway along
  // the viaduct, the sheet's reduced-motion rule). Needs the dev server: npm run dev, and
  // DREAM_APP where it does not answer on 5173.
  if (only.includes('station')) {
    const app = process.env.DREAM_APP || 'http://localhost:5173'
    for (const [name, at] of [['day', '2026-04-08T13:00:00'], ['night', '2026-04-08T21:30:00']]) {
      const shot = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' })
      await shot.addInitScript(() => localStorage.setItem('jp-skin', 'station'))
      await shot.clock.install({ time: new Date(at) })
      await shot.goto(`${app}/dev/missions`)
      await shot.waitForSelector('.tpr__art')
      await shot.clock.runFor(4000)
      await shot.waitForTimeout(1500)
      await shot.addStyleTag({ content: 'body * { visibility: hidden; animation: none !important } .tpr__art, .tpr__art *, .tdy-dial__disc, .tdy-dial__disc * { visibility: visible } .tpr-fall, .tpr-fall * { visibility: hidden !important }' })
      const box = await shot.locator('.tpr__art').boundingBox()
      await shot.screenshot({ path: join(work, `station-${name}.png`), clip: { ...box, height: Math.min(box.height, 844 - box.y) } })
      art('still', `station-${name}.png`, join(OUT, `station-${name}.webp`))
      await shot.close()
    }
  }
} finally {
  await browser.close()
  rmSync(work, { recursive: true, force: true })
}
