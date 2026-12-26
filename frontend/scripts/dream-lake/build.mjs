// 夢の湖 — Dream lake's pictures, built (plan 360).
//
//   cd frontend && node scripts/dream-lake/build.mjs [--only=lake,living,clouds,cars,grounds,disc,mark,figures,trains,station]
//
// Writes public/skin/dream/<REV>/, and where the lake's parts stand in
// src/components/station/print/lake.json. Needs g++ (the sky), a python3 with
// bpy (Blender as a module, for the lakes alone), numpy, scipy and Pillow
// (DREAM_PYTHON names another), and Playwright's Chromium, which sets the
// type and the masks; and what the place is made of that nobody here made,
// which sources.py fetches into DREAM_SOURCES. What the
// app moves is then cut to the size it is seen at (fit.py). The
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
import { NOSE } from '../../src/components/station/print/dreamTrain.js'
import { MARK_INK, MARK_ROAD } from '../../src/components/ui/markPaths.js'

export const REV = 4
// How many moments of the clouds are drawn, for the app to melt one into the
// next (the last into the first).
const CLOUDS = 6

const HERE = dirname(fileURLToPath(import.meta.url))
const FRONT = resolve(HERE, '../..')
// DREAM_OUT puts them elsewhere, to try something.
const OUT = process.env.DREAM_OUT || join(FRONT, 'public/skin/dream', String(REV))
const FACES = join(FRONT, 'node_modules/@fontsource')
const python = process.env.DREAM_PYTHON || 'python3'
const only = (process.argv.find(a => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean)
const wants = part => only.length === 0 || only.includes(part)

// DREAM_SPP renders rougher, to look at it sooner: never what is committed.
const spp = samples => Number(process.env.DREAM_SPP) || samples

// DREAM_WORK keeps the folder the renders are made in, to look at them.
const work = process.env.DREAM_WORK || mkdtempSync(join(tmpdir(), 'dream-lake-'))
mkdirSync(work, { recursive: true })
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
  if (wants('lake') || wants('living') || wants('clouds') || wants('cars')) {
    const type = (file, text) => readFileSync(join(HERE, file), 'utf8')
      .replace('FONTS', pathToFileURL(join(FACES, 'm-plus-rounded-1c/files')).href)
      .replace('FACES', faces('Rounded', 'm-plus-rounded-1c', 800, text))
    await print('sign', 930, 420, type('sign.html', 'つじかなん'))
    run('g++', ['-O3', '-march=native', '-ffast-math', '-fopenmp', '-o', 'sky', join(HERE, 'sky.cpp')])
    // The three frames: Today's on a phone and at the desk, and the public
    // page's front (landing/dream.css), where the words have the sky and the
    // train comes in from the left (turned). In Today's, the disc (sx, sy)
    // stands on the dial's centre (components/station/print/dreamLake.js);
    // the horizon (hz) is low, so that the place fills what the dial, the
    // missions and Depart leave open. The rest is where things stand in it,
    // in metres: scene.py.
    const frames = {
      'lake-*': [1080, 2337, spp(40), ['f=.498', 'hz=.712', 'sx=.5', 'sy=.267'],
        ['edge=9.2', 'sign=1.98', 'signy=6.9', 'lamp=-2.67', 'lampy=6.7', 'head=6', 'mills=-.155', 'fuji=1100']],
      'lake-*-wide': [1920, 1200, spp(40), ['f=.9', 'hz=.742', 'sx=.435', 'sy=.26'],
        ['edge=11', 'sign=3.9', 'signy=8.2', 'lamp=6.62', 'lampy=8.6', 'bench=2.2', 'benchy=9.2', 'mills=-.52', 'head=3.5', 'fuji=900']],
      'front-*': [1920, 1080, spp(40), ['f=.9', 'hz=.735', 'sx=.74', 'sy=.36'],
        ['turned=1', 'off=6', 'edge=11', 'sign=.95', 'signy=8.8', 'lamp=6.5', 'lampy=7.2', 'head=3', 'mills=-.12', 'fuji=1150', 'bench=3.8', 'benchy=7.9']],
    }
    // Its sky: the clear one, and the photographed clouds on it, in the frame
    // (`view`) and all round (`env`, what lights the place and what it
    // mirrors). `faint` is how much of them there is there.
    const heavens = (day, frame, ar, size, faint) => {
      const keys = [day, ...frame, `ar=${ar}`]
      run('./sky', ['env', 'env.bin', '2048', '1024', ...keys])
      if (size) run('./sky', ['view', 'view.bin', ...size, ...keys])
      run(python, [join(HERE, 'clouds.py'), 'behind', day, ...frame.slice(0, 2), ...(size ? [`W=${size[0]}`, `H=${size[1]}`] : []), `faint=${faint}`])
    }
    // DREAM_HOUR builds one alone, 'night' or 'day'.
    const hours = [['night', '0', '1.0', '.22'], ['day', '1', '.96', '.07']].filter(([name]) => !process.env.DREAM_HOUR || process.env.DREAM_HOUR === name)
    // The two Today moves, in the parts it is moved in (scene.py's `part`),
    // under a sky with no cloud: the clouds are the app's own (clouds.py's
    // `bank`), and so is the train.
    const keep = join(FRONT, 'src/components/station/print/lake.json')
    const only1 = process.env.DREAM_FRAME      // one frame alone: 'lake-night-wide'
    const part1 = process.env.DREAM_PART       // and of it one part: 'far', 'near', 'town' (after its far), 'cast' or 'waves'
    if (wants('living')) {
      for (const [name, day, exposure, bloom] of hours) {
        for (const [frameName, [width, height, samples, frame, place]] of Object.entries(frames).filter(([n]) => n.startsWith('lake'))) {
          const id = frameName.replace('*', name)
          if (only1 && only1 !== id) continue
          const f = Number(frame[0].slice(2)), hz = Number(frame[1].slice(3))
          const size = [width, height].map(String), air = [day, ...frame, `ar=${width / height}`]
          const light = [`exposure=${exposure}`, `bloom=${bloom}`]
          // A band of the frame, measured from the horizon as the lens sees
          // it, on whole rows.
          const row = v => (Math.round(Math.min(1, Math.max(0, v)) * height) / height).toFixed(6)
          const band = (up, down) => [`top=${row(hz - up * f)}`, `foot=${row(hz + down * f)}`]
          const file = part => join(OUT, `${id}-${part}.webp`)
          const scene = (part, keys, rays = samples) => run(python, [join(HERE, 'scene.py'), `${part}.bin`, ...size, String(rays), day, ...frame, ...place, ...keys])
          heavens(day, frame, width / height, null, '.55')
          run('./sky', ['air', 'air.bin', String(width / 2), String(Math.round(height / 2)), ...air])
          art('finish', 'air.bin', file('air'), exposure, bloom)
          const boxes = { air: [0, 0, 1, 1] }
          const cut = (part, keys, rays, behind = []) => {
            scene(part, [`part=${part}`, ...keys], rays)
            art('part', `${part}.bin`, 'air.bin', file(part), ...behind, `tall=${height}`, ...light, ...keys)
            boxes[part] = JSON.parse(readFileSync(join(work, `${id}-${part}.json`), 'utf8'))
          }
          const out = band(1, .27)
          const note = () => {
            const all = existsSync(keep) ? JSON.parse(readFileSync(keep, 'utf8')) : {}
            all[id] = part1 ? { ...all[id], ...boxes } : boxes
            const lines = Object.entries(all).map(([k, parts]) => `  "${k}": {\n${Object.entries(parts).map(([p, box]) => `    "${p}": ${JSON.stringify(box).replaceAll(',', ', ')}`).join(',\n')}\n  }`)
            writeFileSync(keep, `{\n${lines.join(',\n')}\n}\n`)
          }
          for (const [part, keys] of [['far', out], ['near', band(.6, 1)]]) if (!part1 || part1 === part) cut(part, keys)
          if (part1 && !['waves', 'cast', 'town'].includes(part1)) { note(); continue }
          if (day === '0' && (!part1 || part1 === 'town')) {
            const down = .6
            for (const hand of [0, 1, 2]) {
              run('./sky', ['star', 'star.bin', size[0], String(Math.round(height * down)), ...air, `down=${down}`, `hand=${hand}`])
              art('lone', 'star.bin', file(`star${hand}`), `exposure=${exposure}`)
              boxes[`star${hand}`] = [0, 0, 1, down]
              cut(`town${hand}`, band(.105, .097), spp(24), ['far.bin', ...out.map(k => `b${k}`), 'q=72'])
            }
          }
          if (part1 === 'town') { note(); continue }
          if (day === '0' && (!part1 || part1 === 'cast')) {
            const [top, foot] = band(.06, .27).map(k => Number(k.split('=')[1]))
            scene('cast', ['part=cast', `top=${top}`, `foot=${foot}`], spp(32))
            art('cast', 'cast.bin', file('cast'), '1.6')
            boxes.cast = [0, top, 1, Number((foot - top).toFixed(6))]
          }
          if (part1 === 'cast') { note(); continue }
          // The waves the near part's own water melts into, a moment apart.
          const [top, foot] = band(.024, .27).map(k => Number(k.split('=')[1]))
          for (const wave of [1, 2, 3, 4, 5]) {
            scene('wave', ['part=water', `t=${wave * .6}`, `top=${top}`, `foot=${foot}`], spp(32))
            art('lone', 'wave.bin', file(`wave${wave}`), `exposure=${exposure}`)
            boxes[`wave${wave}`] = [0, top, 1, Number((foot - top).toFixed(6))]
          }
          art('ripple', 'wave.bin', file('ripple'), String(f), String(hz), String(width / height), String(top), String(foot))
          boxes.ripple = boxes.wave1
          note()
        }
      }
    }
    // The clouds, on a strip that joins its own end, and the train, as it is
    // seen through a window stood on its side, and one across its nose
    // (scene.py's studio): one set does for both frames.
    if (wants('clouds')) for (const [name, day, exposure] of hours) {
      run(python, [join(HERE, 'clouds.py'), 'bank', day, String(CLOUDS)])
      for (let i = 0; i < CLOUDS; i++) art('lone', `bank${i}.bin`, join(OUT, `clouds${i}-${name}.webp`), `exposure=${exposure}`, 'q=50', 'thin=55', 'melt=6')
      art('mist', join(OUT, `mist-${name}.webp`), day === '0' ? '9cc4ea' : 'ffffff')
    }
    if (wants('cars')) {
      const [, , , frame, place] = frames['lake-*']
      const lean = ['q=70', 'thin=60']               // they are many, and seen small
      const car = process.env.DREAM_CAR ?? ''       // one picture alone: 'side', 'tail', 'inside', 'flat', 'nose', 'light'
      const has = what => !car || car === what
      for (const [name, day, exposure, bloom] of hours) {
        const light = [`exposure=${exposure}`, `bloom=${bloom}`], warm = `warm=${day === '0' ? .2 : 0}`, file = part => join(OUT, `car-${part}-${name}.webp`)
        heavens(day, frame, .4621, null, '.8')
        const seen = (part, metres, tall, points, rays, keys = []) => run(python, [join(HERE, 'scene.py'), `${part}.bin`, String(Math.round(metres * points)), String(Math.round(tall * points)), String(spp(rays)), day, ...frame, ...place, `part=${part}`, ...keys])
        for (const [who, lead, kind] of [['lead', 1, 0], ['a', 0, 0], ['b', 0, 1]]) {
          if (kind === 0 && has('side')) {
            seen('side', 16.82, 4.12, 88, 48, [`lead=${lead}`])
            art('coach', 'side.bin', file(lead ? 'body' : 'side'), `lead=${lead}`, warm, ...light, ...lean)
          }
          if (kind === 0 && has('flat')) {
            const flat = lead ? 'flat-lead' : 'flat'
            seen('flat', lead ? 19.22 : 16.82, 4.12, 34, 32, [`lead=${lead}`])
            art('lone', 'flat.bin', file(flat), light[0])
            art('wet', file(flat), file(flat.replace('flat', 'wet')), day === '0' ? '1.35' : '1')
          }
          if (has('inside')) for (const pose of [0, 1]) {
            seen('inside', 20, 1.71, 88, 48, [`lead=${lead}`, `kind=${kind}`, `pose=${pose}`])
            if (!pose) art('lone', 'inside.bin.far', file(`${who}-far`), light[0], ...lean)
            art('lone', 'inside.bin.near', file(`${who}-near${pose}`), light[0], ...lean)
          }
        }
        if (has('tail')) {
          seen('side', 16.82, 4.12, 88, 48, ['rear=1'])
          art('coach', 'side.bin', file('tail'), 'rear=1', `dark=${day === '0' ? .010 : .030}`, warm, ...light, ...lean)
        }
        if (has('nose')) {
          writeFileSync(join(work, 'nose.txt'), NOSE.join(' '))
          seen('nose', 6, 4.12, 84, 24)
          art('noses', 'nose.bin', file('nose0'), file('nose1'), String(NOSE.length), exposure)
        }
      }
      if (has('light')) art('shine', OUT)
    }
    if (wants('lake')) for (const [name, day, exposure, bloom] of hours) {
      for (const [frameName, [width, height, samples, frame, place]] of Object.entries(frames)) {
        if (only1 && only1 !== frameName.replace('*', name)) continue
        const size = [width, height].map(String)
        heavens(day, frame, width / height, size, '1')
        run(python, [join(HERE, 'scene.py'), 'lake.bin', ...size, String(samples), day, ...frame, ...place])
        art('finish', 'lake.bin', join(OUT, `${frameName.replace('*', name)}.webp`), exposure, bloom)
      }
    }
  }
  // And what of it the app moves, cut to the size it is seen at.
  if (['living', 'clouds', 'cars'].some(wants)) run(python, [join(HERE, 'fit.py'), OUT, join(FRONT, 'src/components/station/print/lake.json')])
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
  if (!process.env.DREAM_WORK) rmSync(work, { recursive: true, force: true })
}
