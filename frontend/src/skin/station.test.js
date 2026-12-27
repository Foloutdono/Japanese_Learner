import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { STATION_REV } from './art'
import { GATES, viewFor, viewSrc, viewStyle } from './station'
import views from '../components/chrome/views.json'
import { getTabs, linePattern } from '../config/tabs'
import en from '../locales/en'

// The station's pictures (plan 369, scripts/station-art): one revision,
// named in four places that cannot import one another.
const FRONT = fileURLToPath(new URL('../..', import.meta.url))
const read = path => readFileSync(join(FRONT, path), 'utf8')
const OUT = join(FRONT, 'public/skin/station', String(STATION_REV))
const CSS = read('src/index.css') + read('landing/station.css')
const SEASONS = ['spring', 'summer', 'autumn', 'winter']
const HOURS = ['night', 'day']

const views_ = [...new Set([...GATES.map(gate => viewFor(`/${gate}`)), viewFor('/anywhere')])]
// Every pattern a line is given, read off its table, and the one a line
// nobody gave a pattern falls back on.
const named = [...read('src/config/tabs.js').match(/const PATTERN = \{([\s\S]*?)\n\}/)[1].matchAll(/'(\/[\w/]+)':/g)].map(m => m[1])
const patterns = [...new Set([...named, '/nowhere'].map(path => linePattern(path).match(/\/([\w-]+)\.svg/)[1]))]

describe('the station\'s pictures', () => {
  it('are one revision, in the build, the app and the sheet, and the only one kept', () => {
    expect(read('scripts/station-art/build.mjs')).toContain(`export const REV = ${STATION_REV}\n`)
    expect(views.rev).toBe(STATION_REV)
    const revs = new Set([...CSS.matchAll(/\/skin\/station\/(\d+)\//g)].map(m => Number(m[1])))
    expect([...revs]).toEqual([STATION_REV])
    expect(readdirSync(join(FRONT, 'public/skin/station'))).toEqual([String(STATION_REV)])
  })

  it('are all there, and none is drawn by nobody', () => {
    const asked = [
      ...views_.flatMap(view => SEASONS.flatMap(season => HOURS.flatMap(hour => [false, true].map(desk => viewSrc(view, season, hour, desk).split('/').at(-1))))),
      ...patterns.map(name => `${name}.svg`),
      ...[...CSS.matchAll(/\/skin\/station\/\d+\/([\w.-]+)/g)].map(m => m[1]),
    ]
    expect(readdirSync(OUT).sort()).toEqual([...new Set(asked)].sort())
  })

  // One view is on the screen and three are fetched ahead of a tap.
  it('weigh what a phone on a train can fetch', () => {
    for (const file of readdirSync(OUT)) {
      const limit = file.endsWith('.svg') ? 4 : file.endsWith('-wide.webp') ? 160 : 100
      expect(statSync(join(OUT, file)).size / 1024, file).toBeLessThan(limit)
    }
  })
})

describe('the view behind a screen', () => {
  it('is its gate\'s own, and none behind Today, which draws its print', () => {
    expect(viewFor('/today')).toBeNull()
    expect(viewFor('/learn/vocab/N5')).toBe(viewFor('/learn'))
    expect(new Set(getTabs(en).map(tab => viewFor(tab.path)).filter(Boolean)).size).toBe(GATES.length)
    // A run holds the view's top close, and the platform's is a roof.
    expect(viewFor('/practice')).toBe('station')
    expect(viewFor('/practice/reading/run')).toBe('lake')
  })

  it('has its sky before its picture, in every season and hour', () => {
    for (const month of [0, 3, 6, 9]) {
      const style = viewStyle('lake', new Date(2026, month, 15))
      expect(Object.values(style).every(Boolean)).toBe(true)
      expect(style['--sky-day']).toMatch(/^linear-gradient\(/)
    }
  })
})
