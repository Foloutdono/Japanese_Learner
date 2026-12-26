import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DREAM_REV, dreamArt } from './art'
import { CUTS, LAKE, dreamLook, lakePictures } from '../components/station/print/dreamLake'

// Dream lake's pictures (plan 360, scripts/dream-lake): one revision,
// named in three places that cannot import one another.
const FRONT = fileURLToPath(new URL('../..', import.meta.url))
const read = path => readFileSync(join(FRONT, path), 'utf8')
const PUBLIC = join(FRONT, 'public')
const OUT = join(PUBLIC, 'skin/dream', String(DREAM_REV))
// Every part of the lake, which the app names from the build's own list
// (station/print/lake.json).
const lakes = ['dream-night', 'dream-day'].flatMap(look => Object.keys(LAKE).flatMap(device => [...lakePictures(look, device), ...lakePictures(look, device, true)]))
// The app's sheet, and the public pages', whose front is one of them.
const CSS = read('src/index.css') + read('landing/dream.css') + read('public/landing/legal.css')

function walk(dir) {
  return readdirSync(dir).flatMap(name => {
    const at = join(dir, name)
    return statSync(at).isDirectory() ? walk(at) : /\.(js|jsx)$/.test(name) && !name.includes('.test.') ? [at] : []
  })
}

describe('Dream lake\'s pictures', () => {
  it('are one revision, in the build, the app and the sheet, and the only one kept', () => {
    expect(read('scripts/dream-lake/build.mjs')).toContain(`export const REV = ${DREAM_REV}\n`)
    const revs = new Set([...CSS.matchAll(/\/skin\/dream\/(\d+)\//g)].map(m => Number(m[1])))
    expect([...revs]).toEqual([DREAM_REV])
    expect(readdirSync(join(PUBLIC, 'skin/dream'))).toEqual([String(DREAM_REV)])
  })

  it('are all there, and none is drawn by nobody', () => {
    const asked = new Set([...lakes, ...[...CSS.matchAll(/\/skin\/dream\/\d+\/([\w-]+)\.webp/g)].map(m => m[1])])
    // The app names them by hand (dreamArt('disc')) or in a table beside
    // it: every quoted word that is a picture's name counts as asking.
    const code = walk(join(FRONT, 'src')).filter(f => !f.endsWith('art.js')).map(f => readFileSync(f, 'utf8')).filter(s => s.includes('dreamArt')).join('\n')
    const kept = readdirSync(OUT).map(f => f.replace(/\.webp$/, ''))
    for (const name of kept) if (code.includes(`'${name}'`) || code.includes(`'${name.replace(/-wide$/, '')}'`)) asked.add(name)
    for (const name of asked) expect(existsSync(join(PUBLIC, dreamArt(name))), name).toBe(true)
    expect(kept.filter(name => !asked.has(name))).toEqual([])
  })

  // The mills' towers are in the picture and their blades are the app's: the
  // two are told where they stand apart (scene.py is Python).
  it('stand their mills where the app turns the blades', () => {
    const table = (text, name) => [...text.match(new RegExp(`${name} = [[(]{2}([^\\n]+)[\\])]{2}`))[1].matchAll(/[\d.]+/g)].map(m => Number(m[0]))
    const scene = read('scripts/dream-lake/scene.py'), app = read('src/components/station/print/dreamLake.js'), build = read('scripts/dream-lake/build.mjs')
    expect(table(scene, 'MILLS').length).toBe(9)
    expect(table(app, 'MILLS')).toEqual(table(scene, 'MILLS'))
    expect(scene).toContain(`HUB, BLADE, FACING = ${app.match(/HUB = (\d+)/)[1]}., ${app.match(/BLADE = (\d+)/)[1]}., `)
    for (const { mills } of Object.values(LAKE)) expect(build).toContain(`'mills=${String(mills).replace('-0.', '-.')}'`)
  })

  // What fit.py cuts and what the app lays out are one thing said twice: a
  // picture laid out in other proportions than its file's is drawn again as
  // large as it is seen, and a phone runs out of textures.
  it('are cut as the app lays them out', () => {
    const fit = read('scripts/dream-lake/fit.py'), row = name => fit.match(new RegExp(`^${name} = (.+)$`, 'm'))[1]
    for (const [size, points] of Object.entries(CUTS)) if (size !== 'whole') expect(row('SIZES'), size).toContain(`'${size}': (${points.join(', ')})`)
    const said = n => String(n).replace('0.', '.')
    for (const { name, drift, dial } of Object.values(LAKE)) {
      expect(row('DRIFT'), name).toContain(`'${name}': (${drift.map(said).join(', ')}, `)
      expect(row('DISCS'), name).toContain(`'${dial.light}': ${dial.disc}`)
    }
    for (const time of ['day', 'night']) {
      const { disc, band } = dreamLook(`dream-${time}`)
      expect(row('GLOWS')).toContain(`'${time}': ('${disc.glow.slice(1)}', ${said(disc.glowOp)})`)
      expect(fit).toContain(`('${time}', '${band.slice(1)}')`)
      expect(CSS).toContain(`--dream-top: ${band};`)
    }
  })

  // The lake is moved in its parts, so it is more to fetch than the one
  // picture it was (92 KB): the clouds are a strip wider than the frame, the
  // train its cars at each size they are seen, its people near and far, its nose at every angle it is
  // seen at and what it lights. The waves and the clouds' other moments come
  // after it is up, and never under reduced motion.
  it('stay light: what a phone fetches of the lake, its page\'s ground and the disc', () => {
    const size = name => statSync(join(OUT, `${name}.webp`)).size
    for (const theme of ['night', 'day']) {
      const all = [...lakePictures(`dream-${theme}`, 'phone'), `ramp-${theme}`, 'disc']
      expect(all.reduce((sum, name) => sum + size(name), 0), theme).toBeLessThan(880_000)
      expect(lakePictures(`dream-${theme}`, 'phone', true).reduce((sum, name) => sum + size(name), 0), `${theme}, later`).toBeLessThan(540_000)
    }
  })
})
